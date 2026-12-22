import { hashPassword } from '../src/lib/bazaar/auth.ts'

export const TEST_XMR_ADDRESS =
  '44i9hHHPSzLKmHvFPbbgF1YQ7SKkQTkmFDV54FeAa2G5VBcR7gBRmUhE7ypnxJDFC5eJUx9h78jQLV8RH88dC2o3JCgG7Sw'

export const TEST_MULTISIG_ADDRESS =
  '41qM1vzTceDXBFEUhyLPNrJihuiEP4sCZitayCme1x6338JgZQqiTjvM7onHQzxczD4vbiP6pnoCL5jsCkwM6vNBJd3B6Y2'

export type FixtureUser = {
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

type Store = {
  sqlGet<T>(sql: string, params?: Array<string | number | null>): Promise<T | undefined>
  sqlRun(sql: string, params?: Array<string | number | null>): Promise<void>
}

const USER_SELECT =
  'select id, username, pgp_public_key, pgp_fingerprint, xmr_address, bio, bonded, bond_xmr, completed_trades from users where username = ?'

export async function insertTestUser(
  db: Store,
  input: { id: string; username: string; address?: string | null; createdAt?: string }
): Promise<FixtureUser> {
  await db.sqlRun(
    `insert into users (id, username, password_hash, pgp_public_key, pgp_fingerprint, xmr_address, bio, bonded, bond_xmr, completed_trades, created_at)
     values (?, ?, ?, null, null, ?, '', 0, '0', 0, ?)`,
    [input.id, input.username, hashPassword('fixture-pass-1'), input.address === undefined ? TEST_XMR_ADDRESS : input.address, input.createdAt ?? new Date().toISOString()]
  )
  const user = await db.sqlGet<FixtureUser>(USER_SELECT, [input.username])
  if (!user) throw new Error(`fixture user ${input.username} was not stored`)
  return user
}

export async function loadTestUser(db: Store, username: string): Promise<FixtureUser> {
  const user = await db.sqlGet<FixtureUser>(USER_SELECT, [username])
  if (!user) throw new Error(`missing user ${username}`)
  return user
}
