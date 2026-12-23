import { isBazaarAdminUsername, type BazaarUser } from './auth'
import { newId, nowIso, sqlAll, sqlGet, sqlRun } from './db'
import { BazaarError, looksLikeSeed } from './http'
import { publicAvatarImage } from './image'
import { assertNotBanned, assertNotMuted } from './moderation'
import { notifyChatMentions } from './notifications'

export const CHAT_BODY_MAX = 1000
export const CHAT_DEFAULT_LIMIT = 80
export const CHAT_MAX_LIMIT = 100

const CHAT_ID_RE = /^cht_[a-z0-9]+$/

type ChatRow = {
  id: string
  user_id: string
  body: string
  created_at: string
  username: string
  pgp_fingerprint: string | null
  avatar_url: string | null
  is_mediator: number | boolean | string | null
}

export type ChatMessage = {
  id: string
  username: string
  body: string
  createdAt: string
  pgpVerified: boolean
  pgpFingerprint: string | null
  avatarUrl: string | null
  isMediator: boolean
  isAdmin: boolean
  mine: boolean
}

function asBool(value: unknown): boolean {
  return value === true || value === 1 || value === '1'
}

function truncatedFingerprint(value: string | null): string | null {
  const fingerprint = String(value ?? '').trim()
  if (!fingerprint) return null
  if (fingerprint.length <= 16) return fingerprint
  return `${fingerprint.slice(0, 8)}…${fingerprint.slice(-8)}`
}

function publicMessage(row: ChatRow, viewerId: string): ChatMessage {
  const fingerprint = row.pgp_fingerprint?.trim() || null
  return {
    id: row.id,
    username: row.username,
    body: row.body,
    createdAt: row.created_at,
    pgpVerified: Boolean(fingerprint),
    pgpFingerprint: truncatedFingerprint(fingerprint),
    avatarUrl: publicAvatarImage(row.avatar_url),
    isMediator: asBool(row.is_mediator),
    isAdmin: isBazaarAdminUsername(row.username),
    mine: row.user_id === viewerId
  }
}

const CHAT_SELECT = `select m.id, m.user_id, m.body, m.created_at, u.username, u.pgp_fingerprint, u.avatar_url,
            case when exists (
              select 1 from mediators med where med.user_id = u.id and med.active = 1
            ) then 1 else 0 end as is_mediator
       from bazaar_chat_messages m
       join users u on u.id = m.user_id`

export function parseChatLimit(raw: string | null): number {
  if (raw == null || raw.trim() === '') return CHAT_DEFAULT_LIMIT
  const value = Number(raw)
  if (!Number.isFinite(value) || value <= 0) return CHAT_DEFAULT_LIMIT
  return Math.min(CHAT_MAX_LIMIT, Math.floor(value))
}

export function validateChatBody(raw: unknown): string {
  const text = String(raw ?? '').trim()
  if (text.length < 1 || text.length > CHAT_BODY_MAX) {
    throw new BazaarError('Message must be 1 to 1000 characters.', 400)
  }
  if (looksLikeSeed(text) || /private key/i.test(text)) {
    throw new BazaarError('Do not paste a seed phrase or private key.', 400)
  }
  return text
}

export async function listChatMessages(
  user: BazaarUser,
  input: { after?: string | null; limit?: string | null } = {}
): Promise<ChatMessage[]> {
  const limit = parseChatLimit(input.limit ?? null)
  const after = String(input.after ?? '').trim()
  let rows: ChatRow[]
  if (after) {
    const cursor = CHAT_ID_RE.test(after)
      ? await sqlGet<{ id: string; created_at: string }>('select id, created_at from bazaar_chat_messages where id = ?', [after])
      : undefined
    if (cursor) {
      rows = await sqlAll<ChatRow>(
        `${CHAT_SELECT}
          where m.created_at > ? or (m.created_at = ? and m.id > ?)
          order by m.created_at asc, m.id asc
          limit ?`,
        [cursor.created_at, cursor.created_at, cursor.id, limit]
      )
      return rows.map(row => publicMessage(row, user.id))
    }
  }
  rows = await sqlAll<ChatRow>(
    `${CHAT_SELECT}
      order by m.created_at desc, m.id desc
      limit ?`,
    [limit]
  )
  return rows.reverse().map(row => publicMessage(row, user.id))
}

export async function postChatMessage(user: BazaarUser, rawBody: unknown): Promise<ChatMessage> {
  await assertNotMuted(user)
  const body = validateChatBody(rawBody)
  const id = newId('cht')
  const createdAt = nowIso()
  await sqlRun('insert into bazaar_chat_messages (id, user_id, body, created_at) values (?, ?, ?, ?)', [id, user.id, body, createdAt])
  const row = await sqlGet<ChatRow>(`${CHAT_SELECT} where m.id = ?`, [id])
  if (!row) throw new BazaarError('Could not store the message.', 500)
  await notifyChatMentions(user, body)
  return publicMessage(row, user.id)
}

export async function deleteChatMessage(user: BazaarUser, rawId: unknown): Promise<void> {
  await assertNotBanned(user, 'delete chat messages')
  const id = String(rawId ?? '').trim()
  if (!CHAT_ID_RE.test(id)) throw new BazaarError('Message not found.', 404)
  const row = await sqlGet<{ id: string; user_id: string }>('select id, user_id from bazaar_chat_messages where id = ?', [id])
  if (!row) throw new BazaarError('Message not found.', 404)
  if (row.user_id !== user.id && !isBazaarAdminUsername(user.username)) {
    throw new BazaarError('You can only delete your own messages.', 403)
  }
  if (isBazaarAdminUsername(user.username)) {
    await sqlRun('delete from bazaar_chat_messages where id = ?', [id])
    return
  }
  await sqlRun('delete from bazaar_chat_messages where id = ? and user_id = ?', [id, user.id])
}
