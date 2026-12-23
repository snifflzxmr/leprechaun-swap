/** Normalize SQLite 0/1 and Postgres booleans. */
export function asFlag(value: unknown): boolean {
  return value === true || value === 1 || value === '1' || value === 't' || value === 'true'
}

export const USERNAME_RE = /^[a-z0-9_]{3,24}$/
export const LISTING_ID_RE = /^lst_[a-z0-9]+$/
export const ORDER_ID_RE = /^ord_[a-z0-9]+$/
export const OFFER_ID_RE = /^ofr_[a-z0-9]+$/
export const REVIEW_ID_RE = /^rev_[a-z0-9]+$/
export const NOTICE_ID_RE = /^ntf_[a-z0-9]+$/
export const CHAT_ID_RE = /^cht_[a-z0-9]+$/
