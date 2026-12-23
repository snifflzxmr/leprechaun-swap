import { bazaarStore, newId, nowIso, sqlAll, sqlGet, sqlRun } from './db'

export const DEFAULT_CATEGORIES = [
  { slug: 'products', name: 'Products' },
  { slug: 'services', name: 'Services' },
  { slug: 'digital', name: 'Digital Downloads' },
  { slug: 'jobs', name: 'Jobs / Hire' },
  { slug: 'auctions', name: 'Auctions' },
  { slug: 'local', name: 'Local / Rentals' }
] as const

export type BazaarCategory = {
  slug: string
  name: string
  isDefault: boolean
  listingCount: number
}

const NAME_PATTERN = /^[A-Za-z0-9 /&-]{2,36}$/
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function normalizeCategoryName(value: unknown): string {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
}

export function categorySlug(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return slug
}

export function assertCategoryName(name: string) {
  if (name.length < 2 || name.length > 36) throw new Error('Category name must be 2 to 36 characters.')
  if (!NAME_PATTERN.test(name)) throw new Error('Category name may use letters, numbers, spaces, /, &, and -.')
}

export function isCategorySlug(value: string): boolean {
  return value.length >= 1 && value.length <= 48 && SLUG_PATTERN.test(value)
}

type CategoryRow = {
  slug: string
  name: string
  is_default: number
  listing_count: number | string
}

function publicCategory(row: CategoryRow): BazaarCategory {
  return {
    slug: row.slug,
    name: row.name,
    isDefault: Boolean(row.is_default),
    listingCount: Number(row.listing_count)
  }
}

export async function listCategories(): Promise<BazaarCategory[]> {
  const store = await bazaarStore()
  const hidden = store.kind === 'postgres' ? 'l.hidden_by_admin is not true' : 'coalesce(l.hidden_by_admin, 0) = 0'
  const rows = await sqlAll<CategoryRow>(
    `select c.slug, c.name, c.is_default,
            (select count(*) from listings l where l.category = c.slug and l.status = 'active' and ${hidden}) as listing_count
       from bazaar_categories c
      order by c.is_default desc, c.name asc`
  )
  return rows.map(publicCategory)
}

export async function findCategory(slug: string) {
  if (!isCategorySlug(slug)) return null
  return sqlGet<{ slug: string; name: string; is_default: number }>('select slug, name, is_default from bazaar_categories where slug = ?', [slug])
}

export async function findCategoryByName(name: string) {
  const key = name.toLowerCase()
  return sqlGet<{ slug: string; name: string; is_default: number }>(
    'select slug, name, is_default from bazaar_categories where name_key = ? or slug = ?',
    [key, categorySlug(name)]
  )
}

export async function createCategory(userId: string, rawName: unknown): Promise<{ category: BazaarCategory; created: boolean }> {
  const name = normalizeCategoryName(rawName)
  assertCategoryName(name)
  const existing = await findCategoryByName(name)
  if (existing) {
    const listed = (await listCategories()).find(item => item.slug === existing.slug)
    return {
      category: listed ?? { slug: existing.slug, name: existing.name, isDefault: Boolean(existing.is_default), listingCount: 0 },
      created: false
    }
  }
  const slug = categorySlug(name)
  if (!isCategorySlug(slug)) throw new Error('Category name must include letters or numbers.')
  const slugTaken = await findCategory(slug)
  if (slugTaken) {
    const listed = (await listCategories()).find(item => item.slug === slugTaken.slug)
    return {
      category: listed ?? { slug: slugTaken.slug, name: slugTaken.name, isDefault: Boolean(slugTaken.is_default), listingCount: 0 },
      created: false
    }
  }
  try {
    await sqlRun(
      `insert into bazaar_categories (id, slug, name, name_key, is_default, created_by, created_at)
       values (?, ?, ?, ?, 0, ?, ?)`,
      [newId('cat'), slug, name, name.toLowerCase(), userId, nowIso()]
    )
  } catch {
    const raced = await findCategoryByName(name)
    if (!raced) throw new Error('Could not create that category.')
    const listed = (await listCategories()).find(item => item.slug === raced.slug)
    return {
      category: listed ?? { slug: raced.slug, name: raced.name, isDefault: Boolean(raced.is_default), listingCount: 0 },
      created: false
    }
  }
  const listed = (await listCategories()).find(item => item.slug === slug)
  return {
    category: listed ?? { slug, name, isDefault: false, listingCount: 0 },
    created: true
  }
}

export async function resolveListingCategory(userId: string, body: Record<string, unknown>): Promise<string> {
  const fresh = normalizeCategoryName(body.newCategory ?? '')
  if (fresh) {
    const created = await createCategory(userId, fresh)
    return created.category.slug
  }
  const slug = String(body.category ?? '').trim()
  const found = await findCategory(slug)
  if (!found) throw new Error('Choose a category, or add a new one.')
  return found.slug
}
