import type { BazaarUser } from './auth'
import { newId, nowIso, sqlAll, sqlGet, sqlRun } from './db'
import { BazaarError } from './http'
import { validateCiphertext } from './pgp'
import { assertNotBanned } from './moderation'
import { notifyUser } from './notifications'

const USERNAME_RE = /^[a-z0-9_]{3,24}$/
const LISTING_RE = /^lst_[a-z0-9]+$/

type UserKeyRow = {
  id: string
  username: string
  pgp_public_key: string | null
  pgp_fingerprint: string | null
}

type MessageRow = {
  id: string
  sender_id: string
  recipient_id: string
  ciphertext: string
  sender_fingerprint: string | null
  recipient_fingerprint: string | null
  listing_id: string | null
  created_at: string
  read_at: string | null
  sender_name: string
  recipient_name: string
}

export async function lookupMessenger(username: string): Promise<UserKeyRow | null> {
  const name = username.trim().toLowerCase()
  if (!USERNAME_RE.test(name)) return null
  return (
    (await sqlGet<UserKeyRow>('select id, username, pgp_public_key, pgp_fingerprint from users where username = ?', [name])) ?? null
  )
}

export async function sendDirectMessage(
  user: BazaarUser,
  input: { to: string; ciphertext: string; listingId?: string | null }
) {
  await assertNotBanned(user, 'send messages')
  const recipient = await lookupMessenger(input.to)
  if (!recipient) throw new BazaarError('Recipient not found.', 404)
  if (recipient.id === user.id) throw new BazaarError('You cannot message yourself.', 400)
  if (!recipient.pgp_public_key || !recipient.pgp_fingerprint) {
    throw new BazaarError('That user needs to register a PGP key before receiving encrypted messages.', 400)
  }
  const listingId = String(input.listingId ?? '').trim()
  if (listingId) {
    if (!LISTING_RE.test(listingId)) throw new BazaarError('Listing not found.', 404)
    const listing = await sqlGet<{ id: string }>('select id from listings where id = ?', [listingId])
    if (!listing) throw new BazaarError('Listing not found.', 404)
  }
  const ciphertext = await validateCiphertext(String(input.ciphertext ?? ''))
  const id = newId('dm')
  await sqlRun(
    `insert into direct_messages (
        id, sender_id, recipient_id, ciphertext, sender_fingerprint, recipient_fingerprint, listing_id, created_at, read_at
      ) values (?, ?, ?, ?, ?, ?, ?, ?, null)`,
    [
      id,
      user.id,
      recipient.id,
      ciphertext,
      user.pgp_fingerprint,
      recipient.pgp_fingerprint,
      listingId || null,
      nowIso()
    ]
  )
  await notifyUser({
    username: recipient.username,
    type: 'dm',
    title: 'New encrypted message',
    body: `${user.username} sent you a message.`,
    href: `/bazaar/messages?to=${encodeURIComponent(user.username)}`
  })
  return { id }
}

export async function listDirectThreads(user: BazaarUser) {
  const rows = await sqlAll<MessageRow>(
    `select m.id, m.sender_id, m.recipient_id, m.ciphertext, m.sender_fingerprint, m.recipient_fingerprint,
            m.listing_id, m.created_at, m.read_at, s.username as sender_name, r.username as recipient_name
       from direct_messages m
       join users s on s.id = m.sender_id
       join users r on r.id = m.recipient_id
      where m.sender_id = ? or m.recipient_id = ?
      order by m.created_at desc`,
    [user.id, user.id]
  )
  const threads = new Map<
    string,
    {
      username: string
      lastAt: string
      lastListingId: string | null
      unread: number
      pgpFingerprint: string | null
    }
  >()
  for (const row of rows) {
    const other = row.sender_id === user.id ? row.recipient_name : row.sender_name
    const existing = threads.get(other)
    const unread = row.recipient_id === user.id && !row.read_at ? 1 : 0
    if (!existing) {
      const peer = await lookupMessenger(other)
      threads.set(other, {
        username: other,
        lastAt: row.created_at,
        lastListingId: row.listing_id,
        unread,
        pgpFingerprint: peer?.pgp_fingerprint ?? null
      })
    } else {
      existing.unread += unread
    }
  }
  return [...threads.values()]
}

export async function unreadDirectCount(user: BazaarUser): Promise<number> {
  const row = await sqlGet<{ n: number | string }>(
    'select count(*) as n from direct_messages where recipient_id = ? and read_at is null',
    [user.id]
  )
  return Number(row?.n ?? 0)
}

export async function getDirectThread(user: BazaarUser, username: string) {
  const peer = await lookupMessenger(username)
  if (!peer) throw new BazaarError('Recipient not found.', 404)
  const rows = await sqlAll<MessageRow>(
    `select m.id, m.sender_id, m.recipient_id, m.ciphertext, m.sender_fingerprint, m.recipient_fingerprint,
            m.listing_id, m.created_at, m.read_at, s.username as sender_name, r.username as recipient_name
       from direct_messages m
       join users s on s.id = m.sender_id
       join users r on r.id = m.recipient_id
      where (m.sender_id = ? and m.recipient_id = ?) or (m.sender_id = ? and m.recipient_id = ?)
      order by m.created_at asc`,
    [user.id, peer.id, peer.id, user.id]
  )
  await sqlRun('update direct_messages set read_at = ? where recipient_id = ? and sender_id = ? and read_at is null', [
    nowIso(),
    user.id,
    peer.id
  ])
  return {
    peer: {
      username: peer.username,
      pgpPublicKey: peer.pgp_public_key,
      pgpFingerprint: peer.pgp_fingerprint
    },
    messages: rows.map(row => ({
      id: row.id,
      sender: row.sender_name,
      recipient: row.recipient_name,
      ciphertext: row.ciphertext,
      senderFingerprint: row.sender_fingerprint,
      recipientFingerprint: row.recipient_fingerprint,
      listingId: row.listing_id,
      createdAt: row.created_at,
      readAt: row.read_at,
      mine: row.sender_id === user.id
    }))
  }
}
