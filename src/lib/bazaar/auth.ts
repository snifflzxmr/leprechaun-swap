import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto'
import { newId, nowIso, sqlGet, sqlRun } from './db'
import { publicAvatarImage } from './image'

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
  avatar_url?: string | null
  password_enabled?: number | boolean
  is_banned?: number | boolean | string | null
  is_muted?: number | boolean | string | null
}

const COOKIE = 'lb_bazaar'
const MAX_AGE = 60 * 60 * 24 * 14

export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 128

export function hashPassword(password: string): string {
  const salt = randomBytes(16)
  const key = scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 })
  return `scrypt$16384$8$1$${salt.toString('base64')}$${key.toString('base64')}`
}

export function verifyPassword(password: string, stored: string): boolean {
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) return false
  try {
    const parts = stored.split('$')
    if (parts.length !== 6 || parts[0] !== 'scrypt') return false
    const salt = Buffer.from(parts[4], 'base64')
    const expected = Buffer.from(parts[5], 'base64')
    if (salt.length < 16 || expected.length < 32) return false
    const actual = scryptSync(password, salt, expected.length, {
      N: Number(parts[1]),
      r: Number(parts[2]),
      p: Number(parts[3])
    })
    return actual.length === expected.length && timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}

const DUMMY_PASSWORD_HASH = hashPassword('timing-safe-dummy')

export function verifyPasswordOrDummy(password: string, stored: string | undefined): boolean {
  return verifyPassword(password, stored ?? DUMMY_PASSWORD_HASH) && Boolean(stored)
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString('base64url')
  const expires = new Date(Date.now() + MAX_AGE * 1000).toISOString()
  await sqlRun('insert into sessions (id, user_id, token_hash, expires_at) values (?, ?, ?, ?)', [newId('ses'), userId, sha256(token), expires])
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
  const token = match?.[1]
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return undefined
  return token
}

export async function userFromToken(token: string | undefined): Promise<BazaarUser | null> {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null
  const row = await sqlGet<BazaarUser>(
    `select u.id, u.username, u.pgp_public_key, u.pgp_fingerprint, u.xmr_address, u.bio,
            u.bonded, u.bond_xmr, u.completed_trades, u.avatar_url, u.is_banned, u.is_muted,
            case when u.password_hash like 'scrypt$%' then 1 else 0 end as password_enabled
       from sessions s join users u on u.id = s.user_id
      where s.token_hash = ? and s.expires_at > ?`,
    [sha256(token), nowIso()]
  )
  return row ?? null
}

export async function userFromRequest(request: Request): Promise<BazaarUser | null> {
  return userFromToken(readSessionToken(request))
}

export async function destroySession(token: string | undefined) {
  if (!token) return
  await sqlRun('delete from sessions where token_hash = ?', [sha256(token)])
}

export async function destroyAllSessions(userId: string) {
  await sqlRun('delete from sessions where user_id = ?', [userId])
}

export function passwordEnabled(hash: string | null | undefined): boolean {
  return Boolean(hash && hash.startsWith('scrypt$'))
}

export async function changePassword(userId: string, currentPassword: string, nextPassword: string) {
  if (nextPassword.length < PASSWORD_MIN || nextPassword.length > PASSWORD_MAX) {
    throw new Error('Password must be 8 to 128 characters.')
  }
  const row = await sqlGet<{ password_hash: string }>('select password_hash from users where id = ?', [userId])
  if (!row) throw new Error('Account not found.')
  if (passwordEnabled(row.password_hash) && !verifyPassword(currentPassword, row.password_hash)) {
    throw new Error('Current password is incorrect.')
  }
  await sqlRun('update users set password_hash = ? where id = ?', [hashPassword(nextPassword), userId])
}

/** Server-side Bazaar admin check. Derived only from the stored username. */
export function isBazaarAdminUsername(username: string): boolean {
  return username.trim().toLowerCase() === 'snifflz'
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
    completedTrades: user.completed_trades,
    avatarUrl: publicAvatarImage(user.avatar_url),
    passwordEnabled: Boolean(user.password_enabled),
    isAdmin: isBazaarAdminUsername(user.username)
  }
}

export async function saveAvatar(userId: string, avatarUrl: string | null) {
  await sqlRun('update users set avatar_url = ? where id = ?', [avatarUrl, userId])
}
