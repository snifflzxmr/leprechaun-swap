import type { BazaarUser } from './auth'
import { newId, nowIso, sqlAll, sqlGet, sqlRun } from './db'
import { asFlag, NOTICE_ID_RE, USERNAME_RE } from './flags'
import { BazaarError } from './http'

export type BazaarNotification = {
  id: string
  type: string
  title: string
  body: string
  href: string
  isRead: boolean
  createdAt: string
}

export async function notifyUser(input: {
  username: string
  type: string
  title: string
  body: string
  href: string
}): Promise<void> {
  const username = input.username.trim().toLowerCase()
  if (!USERNAME_RE.test(username)) return
  const exists = await sqlGet<{ username: string }>('select username from users where username = ?', [username])
  if (!exists) return
  await sqlRun(
    `insert into bazaar_notifications (id, username, type, title, body, href, is_read, created_at)
     values (?, ?, ?, ?, ?, ?, 0, ?)`,
    [newId('ntf'), username, input.type.slice(0, 40), input.title.slice(0, 120), input.body.slice(0, 400), input.href.slice(0, 200), nowIso()]
  )
}

export async function listNotifications(user: BazaarUser): Promise<{ unread: number; notifications: BazaarNotification[] }> {
  const unreadRow = await sqlGet<{ n: number | string }>(
    'select count(*) as n from bazaar_notifications where username = ? and is_read = 0',
    [user.username]
  )
  const rows = await sqlAll<{
    id: string
    type: string
    title: string
    body: string
    href: string
    is_read: unknown
    created_at: string
  }>(
    `select id, type, title, body, href, is_read, created_at
       from bazaar_notifications where username = ?
      order by created_at desc, id desc limit 30`,
    [user.username]
  )
  return {
    unread: Number(unreadRow?.n ?? 0),
    notifications: rows.map(row => ({
      id: row.id,
      type: row.type,
      title: row.title,
      body: row.body,
      href: row.href,
      isRead: asFlag(row.is_read),
      createdAt: row.created_at
    }))
  }
}

export async function markNotificationsRead(user: BazaarUser, body: Record<string, unknown>): Promise<{ unread: number }> {
  if (body.all === true) {
    await sqlRun('update bazaar_notifications set is_read = 1 where username = ?', [user.username])
  } else {
    const id = String(body.id ?? '').trim()
    if (!NOTICE_ID_RE.test(id)) throw new BazaarError('Notification not found.', 404)
    const row = await sqlGet<{ id: string }>('select id from bazaar_notifications where id = ? and username = ?', [id, user.username])
    if (!row) throw new BazaarError('Notification not found.', 404)
    await sqlRun('update bazaar_notifications set is_read = 1 where id = ? and username = ?', [id, user.username])
  }
  const unreadRow = await sqlGet<{ n: number | string }>(
    'select count(*) as n from bazaar_notifications where username = ? and is_read = 0',
    [user.username]
  )
  return { unread: Number(unreadRow?.n ?? 0) }
}

const MENTION_RE = /@([a-z0-9_]{3,24})\b/gi

export async function notifyChatMentions(author: BazaarUser, body: string): Promise<void> {
  const seen = new Set<string>()
  for (const match of body.matchAll(MENTION_RE)) {
    const username = match[1]?.toLowerCase() ?? ''
    if (!username || username === author.username || seen.has(username)) continue
    seen.add(username)
    await notifyUser({
      username,
      type: 'mention',
      title: 'You were mentioned in Bazaar Chat',
      body: `${author.username} mentioned you.`,
      href: '/bazaar/chat'
    })
  }
}
