import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import * as openpgp from 'openpgp'
import { newId, nowIso, sqlGet, sqlRun } from './db'
import { BazaarError, looksLikeSeed } from './http'

export const PGP_PUBLIC_KEY_MAX = 16_000
export const PGP_CIPHERTEXT_MAX = 32_000
export const PGP_SIGNED_MAX = 8_000
export const PGP_IDENTITY_PROOF_MAX = 4096
export const PGP_CHALLENGE_TTL_MS = 10 * 60 * 1000

const PRIVATE_KEY_MARK = 'PRIVATE KEY'
const PUBLIC_KEY_BEGIN = '-----BEGIN PGP PUBLIC KEY BLOCK-----'
const PUBLIC_KEY_END = '-----END PGP PUBLIC KEY BLOCK-----'
const MESSAGE_BEGIN = '-----BEGIN PGP MESSAGE-----'
const MESSAGE_END = '-----END PGP MESSAGE-----'
const SIGNED_BEGIN = '-----BEGIN PGP SIGNED MESSAGE-----'
const FINGERPRINT_RE = /^[A-F0-9]{40}$/

export type ParsedPgpKey = {
  armored: string
  fingerprint: string
  userId: string | null
}

export type PgpChallengePurpose = 'register' | 'login' | 'link'

export type IssuedPgpChallenge = {
  challengeId: string
  fingerprint: string
  encryptedChallenge: string
  cleartextChallenge: string
  expiresAt: string
}

type ChallengeRow = {
  id: string
  purpose: string
  username: string | null
  user_id: string | null
  fingerprint: string
  public_key: string
  password_hash: string | null
  code_hash: string
  challenge: string
  expires_at: string
  consumed_at: string | null
}

function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

function hashesEqual(left: string, right: string): boolean {
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export function normalizeFingerprint(value: string): string {
  return value.replaceAll(' ', '').trim().toUpperCase()
}

export function isPgpFingerprint(value: string): boolean {
  return FINGERPRINT_RE.test(normalizeFingerprint(value))
}

export function rejectPgpSecrets(value: string): void {
  const text = value.trim()
  if (!text) return
  if (text.toUpperCase().includes(PRIVATE_KEY_MARK)) {
    throw new BazaarError('Paste a PGP public key or ciphertext, not a private key.', 400)
  }
  if (looksLikeSeed(text)) {
    throw new BazaarError('Seed phrases and private keys are not accepted.', 400)
  }
}

function armoredBlock(value: string, begin: string, end: string, label: string): string {
  const text = value.replaceAll('\r\n', '\n').trim()
  rejectPgpSecrets(text)
  if (text.length > PGP_PUBLIC_KEY_MAX && begin === PUBLIC_KEY_BEGIN) {
    throw new BazaarError('PGP public key is too long.', 400)
  }
  const start = text.indexOf(begin)
  const stop = text.indexOf(end)
  if (start < 0 || stop < 0 || stop < start) {
    throw new BazaarError(`Paste a valid armored ${label}.`, 400)
  }
  return text.slice(start, stop + end.length)
}

export async function parsePublicKey(armored: string): Promise<ParsedPgpKey> {
  const block = armoredBlock(armored, PUBLIC_KEY_BEGIN, PUBLIC_KEY_END, 'PGP public key')
  let key: openpgp.PublicKey
  try {
    key = await openpgp.readKey({ armoredKey: block })
  } catch {
    throw new BazaarError('That PGP public key could not be parsed.', 400)
  }
  if (key.isPrivate()) throw new BazaarError('Paste a PGP public key, not a private key.', 400)
  try {
    if (await key.isRevoked()) throw new BazaarError('That PGP key is revoked.', 400)
  } catch (error) {
    if (error instanceof BazaarError) throw error
    throw new BazaarError('That PGP public key could not be parsed.', 400)
  }
  const expiration = await key.getExpirationTime()
  if (expiration instanceof Date && expiration.getTime() <= Date.now()) {
    throw new BazaarError('That PGP key is expired.', 400)
  }
  try {
    await key.getEncryptionKey()
  } catch {
    throw new BazaarError('That PGP key cannot encrypt messages.', 400)
  }
  const fingerprint = normalizeFingerprint(key.getFingerprint())
  if (!FINGERPRINT_RE.test(fingerprint)) throw new BazaarError('That PGP key fingerprint is invalid.', 400)
  const userIds = key.getUserIDs()
  return {
    armored: key.armor(),
    fingerprint,
    userId: userIds[0] ?? null
  }
}

export async function encryptToKeys(armoredKeys: string[], text: string): Promise<string> {
  const keys = []
  for (const armored of armoredKeys) {
    const parsed = await parsePublicKey(armored)
    keys.push(await openpgp.readKey({ armoredKey: parsed.armored }))
  }
  if (keys.length === 0) throw new BazaarError('A PGP public key is required.', 400)
  const encrypted = await openpgp.encrypt({
    message: await openpgp.createMessage({ text }),
    encryptionKeys: keys,
    format: 'armored'
  })
  return String(encrypted)
}

export async function verifyClearsign(armoredKey: string, signed: string, expected: string): Promise<void> {
  const block = signed.replaceAll('\r\n', '\n').trim()
  rejectPgpSecrets(block)
  if (block.length > PGP_SIGNED_MAX) throw new BazaarError('Signed challenge is too long.', 400)
  if (!block.includes(SIGNED_BEGIN)) throw new BazaarError('Paste a cleartext-signed PGP challenge.', 400)
  const parsedKey = await parsePublicKey(armoredKey)
  let message: openpgp.CleartextMessage
  try {
    message = await openpgp.readCleartextMessage({ cleartextMessage: block })
  } catch {
    throw new BazaarError('That signed challenge could not be parsed.', 400)
  }
  const signedText = message.getText()
  if (signedText !== expected && signedText.trimEnd() !== expected) {
    throw new BazaarError('The signed text does not match the issued challenge.', 400)
  }
  try {
    const key = await openpgp.readKey({ armoredKey: parsedKey.armored })
    const result = await openpgp.verify({ message, verificationKeys: key })
    const signature = result.signatures[0]
    if (!signature) throw new Error('missing signature')
    await signature.verified
  } catch {
    throw new BazaarError('The PGP signature could not be verified.', 400)
  }
}

/** Verify an optional ASCII-armored clearsigned identity proof against a linked public key. */
export async function verifyIdentityProof(armoredKey: string, signed: string): Promise<boolean> {
  const block = signed.replaceAll('\r\n', '\n').trim()
  rejectPgpSecrets(block)
  if (!block) return false
  if (block.length > PGP_IDENTITY_PROOF_MAX) throw new BazaarError('PGP identity proof must be 4096 characters or fewer.', 400)
  if (!block.includes(SIGNED_BEGIN) || !block.includes('-----END PGP SIGNATURE-----')) {
    throw new BazaarError('Paste an ASCII-armored PGP clearsigned identity proof.', 400)
  }
  const parsedKey = await parsePublicKey(armoredKey)
  let message: openpgp.CleartextMessage
  try {
    message = await openpgp.readCleartextMessage({ cleartextMessage: block })
  } catch {
    throw new BazaarError('That PGP identity proof could not be parsed.', 400)
  }
  try {
    const key = await openpgp.readKey({ armoredKey: parsedKey.armored })
    const result = await openpgp.verify({ message, verificationKeys: key })
    const signature = result.signatures[0]
    if (!signature) return false
    await signature.verified
    return true
  } catch {
    return false
  }
}

export async function validateCiphertext(armored: string): Promise<string> {
  const text = armored.replaceAll('\r\n', '\n').trim()
  rejectPgpSecrets(text)
  if (text.length > PGP_CIPHERTEXT_MAX) throw new BazaarError('Encrypted message is too large.', 400)
  if (!text.includes(MESSAGE_BEGIN) || !text.includes(MESSAGE_END)) {
    throw new BazaarError('Messages must be armored PGP ciphertext.', 400)
  }
  const block = armoredBlock(text, MESSAGE_BEGIN, MESSAGE_END, 'PGP message')
  let message: openpgp.Message<string>
  try {
    message = await openpgp.readMessage({ armoredMessage: block })
  } catch {
    throw new BazaarError('That PGP ciphertext could not be parsed.', 400)
  }
  if (message.getEncryptionKeyIDs().length === 0) {
    throw new BazaarError('Messages must be encrypted to a PGP public key.', 400)
  }
  return block
}

function challengeText(purpose: PgpChallengePurpose, challengeId: string, nonce: string): string {
  return `leprechaun-bazaar-pgp:v1:${purpose}:${challengeId}:${nonce}`
}

function encryptedPayload(challenge: string, code: string): string {
  return `Leprechaun Bazaar PGP verification\nChallenge: ${challenge}\nCode: ${code}\n`
}

export function extractChallengeCode(value: string): string {
  const text = value.trim()
  const match = text.match(/(?:^|\n)Code:\s*(\S+)/)
  return (match?.[1] ?? text).trim()
}

export async function issuePgpChallenge(input: {
  purpose: PgpChallengePurpose
  publicKey: string
  username?: string | null
  userId?: string | null
  passwordHash?: string | null
}): Promise<IssuedPgpChallenge> {
  const parsed = await parsePublicKey(input.publicKey)
  const challengeId = newId('pgp')
  const nonce = randomBytes(24).toString('base64url')
  const code = randomBytes(18).toString('base64url')
  const challenge = challengeText(input.purpose, challengeId, nonce)
  const expiresAt = new Date(Date.now() + PGP_CHALLENGE_TTL_MS).toISOString()
  const encryptedChallenge = await encryptToKeys([parsed.armored], encryptedPayload(challenge, code))
  await sqlRun(
    `insert into pgp_challenges (
        id, purpose, username, user_id, fingerprint, public_key, password_hash, code_hash, challenge, expires_at, consumed_at, created_at
      ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, null, ?)`,
    [
      challengeId,
      input.purpose,
      input.username ?? null,
      input.userId ?? null,
      parsed.fingerprint,
      parsed.armored,
      input.passwordHash ?? null,
      sha256Hex(code),
      challenge,
      expiresAt,
      nowIso()
    ]
  )
  return {
    challengeId,
    fingerprint: parsed.fingerprint,
    encryptedChallenge,
    cleartextChallenge: challenge,
    expiresAt
  }
}

export async function consumePgpChallenge(input: {
  challengeId: string
  purpose: PgpChallengePurpose
  code?: string
  signedChallenge?: string
  userId?: string | null
}): Promise<ChallengeRow> {
  const challengeId = String(input.challengeId ?? '').trim()
  if (!/^pgp_[a-z0-9]+$/.test(challengeId)) throw new BazaarError('That PGP challenge is invalid.', 400)
  const row = await sqlGet<ChallengeRow>(
    `select id, purpose, username, user_id, fingerprint, public_key, password_hash, code_hash, challenge, expires_at, consumed_at
       from pgp_challenges where id = ?`,
    [challengeId]
  )
  if (!row || row.purpose !== input.purpose) throw new BazaarError('That PGP challenge is invalid.', 400)
  if (row.consumed_at) throw new BazaarError('That PGP challenge was already used.', 400)
  if (row.expires_at <= nowIso()) throw new BazaarError('That PGP challenge has expired.', 400)
  if (input.userId && row.user_id && row.user_id !== input.userId) {
    throw new BazaarError('That PGP challenge is invalid.', 400)
  }

  const signed = String(input.signedChallenge ?? '').trim()
  const code = extractChallengeCode(String(input.code ?? ''))
  if (signed) {
    await verifyClearsign(row.public_key, signed, row.challenge)
  } else if (code) {
    if (!hashesEqual(sha256Hex(code), row.code_hash)) throw new BazaarError('That PGP verification code is wrong.', 400)
  } else {
    throw new BazaarError('Paste the decrypted code or a cleartext-signed challenge.', 400)
  }

  const consumed = await sqlGet<{ id: string }>(
    `update pgp_challenges set consumed_at = ? where id = ? and consumed_at is null and expires_at > ? returning id`,
    [nowIso(), challengeId, nowIso()]
  )
  if (!consumed) throw new BazaarError('That PGP challenge was already used.', 400)
  return row
}

export async function fingerprintTaken(fingerprint: string, exceptUserId?: string): Promise<boolean> {
  const row = exceptUserId
    ? await sqlGet<{ id: string }>('select id from users where pgp_fingerprint = ? and id <> ?', [fingerprint, exceptUserId])
    : await sqlGet<{ id: string }>('select id from users where pgp_fingerprint = ?', [fingerprint])
  return Boolean(row)
}

export function disabledPasswordHash(): string {
  return `disabled$${randomBytes(32).toString('hex')}`
}
