import { destroyAllSessions, isBazaarAdminUsername, type BazaarUser } from './auth'
import { sqlGet, sqlRun } from './db'
import { asFlag, CHAT_ID_RE, LISTING_ID_RE, USERNAME_RE } from './flags'
import { BazaarError, looksLikeSeed } from './http'

export type ModerationAction = 'ban' | 'unban' | 'mute' | 'unmute'

export async function userFlags(userId: string): Promise<{ banned: boolean; muted: boolean; banReason: string | null }> {
  const row = await sqlGet<{ is_banned: unknown; is_muted: unknown; ban_reason: string | null }>(
    'select is_banned, is_muted, ban_reason from users where id = ?',
    [userId]
  )
  return {
    banned: asFlag(row?.is_banned),
    muted: asFlag(row?.is_muted),
    banReason: row?.ban_reason ? String(row.ban_reason) : null
  }
}

export async function assertNotBanned(user: BazaarUser, action = 'use the Bazaar'): Promise<void> {
  const flags = await userFlags(user.id)
  if (flags.banned) throw new BazaarError(`This account is banned and cannot ${action}.`, 403)
}

export async function assertNotMuted(user: BazaarUser): Promise<void> {
  const flags = await userFlags(user.id)
  if (flags.banned) throw new BazaarError('This account is banned and cannot post in chat.', 403)
  if (flags.muted) throw new BazaarError('This account is muted and cannot post in chat.', 403)
}

export async function usernameBanned(username: string): Promise<boolean> {
  const row = await sqlGet<{ is_banned: unknown }>('select is_banned from users where username = ?', [username])
  return asFlag(row?.is_banned)
}

function requireAdmin(user: BazaarUser) {
  if (!isBazaarAdminUsername(user.username)) throw new BazaarError('Admin access required.', 403)
}

export async function toggleListingHidden(admin: BazaarUser, listingId: string): Promise<{ hidden: boolean }> {
  requireAdmin(admin)
  if (!LISTING_ID_RE.test(listingId)) throw new BazaarError('Listing not found.', 404)
  const listing = await sqlGet<{ id: string; hidden_by_admin: unknown }>('select id, hidden_by_admin from listings where id = ?', [listingId])
  if (!listing) throw new BazaarError('Listing not found.', 404)
  const hidden = !asFlag(listing.hidden_by_admin)
  await sqlRun('update listings set hidden_by_admin = ? where id = ?', [hidden ? 1 : 0, listingId])
  return { hidden }
}

export async function adminDeleteChatMessage(admin: BazaarUser, rawId: unknown): Promise<void> {
  requireAdmin(admin)
  const id = String(rawId ?? '').trim()
  if (!CHAT_ID_RE.test(id)) throw new BazaarError('Message not found.', 404)
  const row = await sqlGet<{ id: string }>('select id from bazaar_chat_messages where id = ?', [id])
  if (!row) throw new BazaarError('Message not found.', 404)
  await sqlRun('delete from bazaar_chat_messages where id = ?', [id])
}

export async function moderateUser(
  admin: BazaarUser,
  username: string,
  action: unknown,
  reason: unknown
): Promise<{ username: string; isBanned: boolean; isMuted: boolean; banReason: string | null }> {
  requireAdmin(admin)
  const name = username.trim().toLowerCase()
  if (!USERNAME_RE.test(name)) throw new BazaarError('User not found.', 404)
  if (name === admin.username.trim().toLowerCase()) throw new BazaarError('You cannot ban or mute yourself.', 403)
  const allowed: ModerationAction[] = ['ban', 'unban', 'mute', 'unmute']
  if (!allowed.includes(action as ModerationAction)) throw new BazaarError('Unknown moderation action.', 400)
  const target = await sqlGet<{ id: string; username: string }>('select id, username from users where username = ?', [name])
  if (!target) throw new BazaarError('User not found.', 404)
  const note = String(reason ?? '').trim()
  if (note.length > 400) throw new BazaarError('Ban reason must be 400 characters or fewer.', 400)
  if (note && looksLikeSeed(note)) throw new BazaarError('Do not paste a seed phrase or private key.', 400)

  if (action === 'ban') {
    await sqlRun('update users set is_banned = ?, ban_reason = ? where id = ?', [1, note || null, target.id])
    await destroyAllSessions(target.id)
  } else if (action === 'unban') {
    await sqlRun('update users set is_banned = ?, ban_reason = ? where id = ?', [0, null, target.id])
  } else if (action === 'mute') {
    await sqlRun('update users set is_muted = ? where id = ?', [1, target.id])
  } else {
    await sqlRun('update users set is_muted = ? where id = ?', [0, target.id])
  }

  const flags = await userFlags(target.id)
  return { username: target.username, isBanned: flags.banned, isMuted: flags.muted, banReason: flags.banReason }
}
