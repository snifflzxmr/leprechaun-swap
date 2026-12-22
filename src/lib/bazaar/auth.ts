import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto'
import { bazaarDb, newId, nowIso } from './db'

export type BazaarUser = {
  id: string
  username: string
  pgp_public_key: string | null
  pgp_fingerprint: string | null
  xmr_address: string | null
  bio: string
  bonded: number
  bond_xmr: string
  completed_trades: number
}

const COOKIE = 'lb_bazaar'
const MAX_AGE = 60 * 60 * 24 * 14

export function hashPassword(password: string): string {
  const salt = randomBytes(16)
  const key = scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 })
  return `scrypt$16384$8$1$${salt.toString('base64')}$${key.toString('base64')}`
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split('$')
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false
  const salt = Buffer.from(parts[4], 'base64')
  const expected = Buffer.from(parts[5], 'base64')
  const actual = scryptSync(password, salt, expected.length, {
    N: Number(parts[1]),
    r: Number(parts[2]),
    p: Number(parts[3])
  })
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

export function createSession(userId: string): string {
  const token = randomBytes(32).toString('base64url')
  const expires = new Date(Date.now() + MAX_AGE * 1000).toISOString()
  bazaarDb()
    .prepare('insert into sessions (id, user_id, token_hash, expires_at) values (?, ?, ?, ?)')
    .run(newId('ses'), userId, sha256(token), expires)
  return token
}

export function sessionCookie(token: string): string {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE}${secure}`
}

export function clearSessionCookie(): string {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`
}

export function readSessionToken(request: Request): string | undefined {
  const cookie = request.headers.get('cookie') ?? ''
  const match = cookie.match(/(?:^|;\s*)lb_bazaar=([^;]+)/)
  return match?.[1]
}

export function userFromToken(token: string | undefined): BazaarUser | null {
  if (!token) return null
  const row = bazaarDb()
    .prepare(
      `select u.id, u.username, u.pgp_public_key, u.pgp_fingerprint, u.xmr_address, u.bio,
              u.bonded, u.bond_xmr, u.completed_trades
         from sessions s join users u on u.id = s.user_id
        where s.token_hash = ? and s.expires_at > ?`
    )
    .get(sha256(token), nowIso()) as BazaarUser | undefined
  return row ?? null
}

export function userFromRequest(request: Request): BazaarUser | null {
  return userFromToken(readSessionToken(request))
}

export function destroySession(token: string | undefined) {
  if (!token) return
  bazaarDb().prepare('delete from sessions where token_hash = ?').run(sha256(token))
}

export function publicUser(user: BazaarUser) {
  return {
    id: user.id,
    username: user.username,
    pgpFingerprint: user.pgp_fingerprint,
    pgpPublicKey: user.pgp_public_key,
    xmrAddress: user.xmr_address,
    bio: user.bio,
    bonded: Boolean(user.bonded),
    bondXmr: user.bond_xmr,
    completedTrades: user.completed_trades
  }
}
