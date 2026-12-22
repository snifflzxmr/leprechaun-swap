import { randomBytes } from 'node:crypto'
import { hashPassword, verifyPassword } from './auth'
import type { BazaarStore } from './db'
import { sandboxEnabled } from './xmrpay'

export const SAMPLE_ADDRESSES = new Set<string>()

const ADDR = {
  oak: '44i9hHHPSzLKmHvFPbbgF1YQ7SKkQTkmFDV54FeAa2G5VBcR7gBRmUhE7ypnxJDFC5eJUx9h78jQLV8RH88dC2o3JCgG7Sw',
  night: '41qM1vzTceDXBFEUhyLPNrJihuiEP4sCZitayCme1x6338JgZQqiTjvM7onHQzxczD4vbiP6pnoCL5jsCkwM6vNBJd3B6Y2',
  cairn: '49u6wf8CxkAU5hJA1nd5dp51s2zV5hnWyZTUoqkmnQT9h3kVVPGzetvLG6fLQhpsabNg6NAGPrEec1hBrUYgaQ4P5K62MrX',
  signal: '47g5XWy9jFaixqEJGoF1PhASsTgVePPCnVdhTnoPNySzagt7SL6qggcjVgAXnUxJzhjkcfKaHTsjCP7Afgk2Le6hPcNCZEN',
  moss: '47EY6NX19TkKJJ1dZKS9VWS2s5jEahppoR6ohsgraMSJQkodpCq7ezncEe3KuxqBwGDtwL1Qk3A3yP243EPHqv943SzWbC1',
  buyer: '45wyj1Z46vaTNMBLXxn5ZGRXSpZMt3GZS8xxoczhPRJ2CkDWmKRk5acHmzeAHj4rR2RWud8x2WYo895hL5asvg8n7FBkduE',
  seller: '41zqxXozmN4N6FXNo8tgybKGMwrEndCZE44rXh9bXZ4a4Q8ZYuBNHT9Dg8Hyx9N6U9C3y4o7gfNK1hjzoGTqF7UgMYpUU9C',
  mediator: '43TqGJAywMx1yKMMLLFrExbY5XG68KQ4dFLum3TkuNKD6uZacdF9zo7C18Vtv3iUajYbfiFoxgm96RuXgudtA2j4FgsaZr2',
  north: '47QfqEEHBpVaroorcrF6j3hqJLvh4HgMF5z7N3xe2jDD9CmscDcoAc8PHkpb3k4iJsese7ETP7NQCdVcaABsm2HRQhjw6cz',
  quiet: '45MmhTtZxaZEP1xBZfjQ1w26znY4AQLE4gRH6RxJ6f6uQjJ8GgPnLfuStktKqVvBPvaWT9pR1qV2Q7CAAP7GdRF4LKUwZkQ'
}

for (const address of Object.values(ADDR)) SAMPLE_ADDRESSES.add(address)

export async function seedIfEmpty(db: BazaarStore) {
  const count = await db.get<{ n: number | string }>('select count(*) as n from users')
  if (Number(count?.n ?? 0) > 0) return

  const claimed =
    db.kind === 'postgres'
      ? await db.get<{ key: string }>(
          `insert into app_kv (key, value) values ('bazaar_seed', '1') on conflict (key) do nothing returning key`
        )
      : await db.get<{ key: string }>(`insert or ignore into app_kv (key, value) values ('bazaar_seed', '1') returning key`)
  if (!claimed) {
    for (let attempt = 0; attempt < 20; attempt++) {
      const again = await db.get<{ n: number | string }>('select count(*) as n from users')
      if (Number(again?.n ?? 0) > 0) return
      await new Promise(resolve => setTimeout(resolve, 50))
    }
    return
  }

  const password = hashPassword('bazaar-demo')
  const created = '2026-12-01T12:00:00.000Z'

  const users: Array<[string, string, string | null, string | null, string, string, number, string, number]> = [
    ['usr_buyer', 'demo_buyer', null, null, ADDR.buyer, 'Demo buyer for trying checkout.', 0, '0', 1],
    ['usr_seller', 'demo_seller', '-----BEGIN PGP PUBLIC KEY BLOCK-----\nDemo seller key\n-----END PGP PUBLIC KEY BLOCK-----', 'A1B2 C3D4 E5F6 7788 9900', ADDR.seller, 'Demo seller. Sample address only.', 1, '2.5', 18],
    ['usr_mediator', 'demo_mediator', null, '11AA 22BB 33CC 44DD 55EE', ADDR.mediator, 'Independent escrow mediator.', 0, '0', 40],
    ['usr_oak', 'oak_privacy', null, '9F01 22AB 77CD 10EF 3344', ADDR.oak, 'Privacy hardware, shipped without an account trail.', 1, '4', 62],
    ['usr_night', 'nightferry', null, null, ADDR.night, 'Wiped machines and quiet logistics.', 0, '0', 11],
    ['usr_cairn', 'cairn_guides', null, 'ABCD EF01 2345 6789 0ABC', ADDR.cairn, 'Guides and design for Monero shops.', 1, '1.5', 27],
    ['usr_signal', 'signal_forge', null, '55AA 66BB 77CC 88DD 99EE', ADDR.signal, 'Node setup and wallet reviews.', 1, '3', 44],
    ['usr_moss', 'moss_relay', null, null, ADDR.moss, 'Anonymous VPS paid in XMR.', 0, '0', 9],
    ['usr_north', 'northfen', null, '0101 2323 4545 6767 8989', ADDR.north, 'Escrow mediator for physical goods.', 0, '0', 31],
    ['usr_quiet', 'quiet_ledger', null, 'FEDC BA98 7654 3210 FEDC', ADDR.quiet, 'Escrow mediator for digital and service trades.', 0, '0', 22]
  ]

  for (const user of users) {
    await db.run(
      `insert into users (id, username, password_hash, pgp_public_key, pgp_fingerprint, xmr_address, bio, bonded, bond_xmr, completed_trades, created_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [user[0], user[1], password, user[2], user[3], user[4], user[5], user[6], user[7], user[8], created]
    )
  }

  const mediators: Array<[string, string, string, string, string, string, string]> = [
    ['med_demo', 'usr_mediator', 'Cairn Desk', 'Neutral 2-of-3 coordinator for first-time trades.', '0.02 XMR or 1%, whichever is higher, paid by the party who opens escrow.', 'Remote', 'English'],
    ['med_north', 'usr_north', 'Northfen Arbitration', 'Physical goods and local handoff disputes.', '1.5% of the order, split if both parties agree.', 'EU / remote', 'English, German'],
    ['med_quiet', 'usr_quiet', 'Quiet Ledger', 'Digital delivery and service milestones.', '0.015 XMR flat for orders under 1 XMR.', 'Remote', 'English, Spanish']
  ]
  for (const mediator of mediators) {
    await db.run('insert into mediators (id, user_id, display_name, blurb, fee_note, region, languages) values (?, ?, ?, ?, ?, ?, ?)', mediator)
  }

  const listings: Array<[string, string, string, string, string, string, string, string, number, number, string, string | null, string | null, string | null, string]> = [
    ['lst_faraday', 'usr_oak', 'Faraday pouch kit', 'Phone and laptop sleeves that block radios.', 'Two lined pouches, one for a phone and one for a small laptop. No branding on the outer cloth. Ships in a plain mailer. Sample listing: do not send real XMR to the demo address.', 'products', 'physical', '0.42', 1, 1, ADDR.oak, null, null, 'Ships worldwide', '2026-12-18T10:00:00.000Z'],
    ['lst_laptop', 'usr_night', 'Wiped travel laptop', 'Used notebook, disks wiped, no accounts attached.', 'A 14-inch laptop with a fresh operating system and no vendor stickers. Pickup or tracked post. The seller address on this sample listing is not a live wallet.', 'products', 'physical', '1.85', 1, 1, ADDR.night, null, null, 'Ships from EU', '2026-12-17T10:00:00.000Z'],
    ['lst_node', 'usr_signal', 'Monero node setup', 'Install and harden a pruned or full node.', 'Remote session covering disk layout, pruning choice, Tor or clearnet RPC, and a view-only wallet check. You keep every key. Nothing is uploaded to this site.', 'services', 'service', '0.65', 1, 1, ADDR.signal, null, null, null, '2026-12-16T10:00:00.000Z'],
    ['lst_design', 'usr_cairn', 'Shopfront design pass', 'A quiet storefront layout for a Monero seller.', 'One revision round for a listing page, receipt note, and checkout copy. Delivered as files you host yourself.', 'services', 'service', '0.38', 1, 0, ADDR.cairn, null, null, null, '2026-12-15T10:00:00.000Z'],
    ['lst_guide', 'usr_cairn', 'View-only wallet field guide', 'Instant download after payment verifies.', 'A short guide to view-only wallets, payment proofs, and what a watch agent can and cannot see. The file unlocks in the order workspace after XMRPay proof verification.', 'digital', 'digital_instant', '0.08', 1, 0, ADDR.cairn, null, 'Leprechaun Bazaar sample guide\n\n1. A view key can see incoming payments. It cannot spend.\n2. Proof mode: the buyer pastes a txid and a tx key or tx proof.\n3. Watch mode: a seller-hosted agent scans with the view key and posts a signed order.paid webhook.\n4. Never paste a seed phrase, mnemonic, or spend key into a marketplace form.\n', null, '2026-12-14T10:00:00.000Z'],
    ['lst_sheet', 'usr_signal', 'Offline bookkeeping sheet', 'A local spreadsheet for XMR income and fees.', 'Plain spreadsheet with columns for date, order id, amount, txid, and notes. No macros and no network calls. Unlocks after payment verification.', 'digital', 'digital_instant', '0.05', 1, 0, ADDR.signal, null, 'date,order_id,amount_xmr,txid,notes\n2026-12-01,ord_example,0.050000000123,,sample row only\n', null, '2026-12-13T10:00:00.000Z'],
    ['lst_react', 'usr_seller', 'Hire: checkout integration', 'Add a non-custodial Monero checkout to a small shop.', 'Scope is one checkout page, amount nonce, and a verify endpoint. Payment goes to the seller address you control. Demo account listing.', 'jobs', 'service', '2.4', 1, 1, ADDR.seller, null, null, null, '2026-12-12T10:00:00.000Z'],
    ['lst_writer', 'usr_cairn', 'Hire: wallet documentation', 'Plain-language docs for a Monero wallet flow.', 'Up to 2,000 words covering send, receive, and proof of payment. One revision.', 'jobs', 'service', '0.9', 1, 1, ADDR.cairn, null, null, null, '2026-12-11T10:00:00.000Z'],
    ['lst_hw', 'usr_oak', 'Airgapped signing device', 'Auction for a wiped hardware signer.', 'Device is factory-reset and sold without a seed. Auction closes at the listed time. Highest bid checks out. Sample address only.', 'auctions', 'physical', '0.7', 1, 1, ADDR.oak, '2027-01-15T18:00:00.000Z', null, 'Ships worldwide', '2026-12-10T10:00:00.000Z'],
    ['lst_poster', 'usr_night', 'Mining poster, framed', 'Auction for a printed poster.', 'Framed print, local pickup preferred. Bidding stays open until the end time.', 'auctions', 'local', '0.12', 1, 1, ADDR.night, '2027-01-08T18:00:00.000Z', null, 'Local pickup', '2026-12-09T10:00:00.000Z'],
    ['lst_desk', 'usr_moss', 'Desk for one week', 'A quiet desk, paid in XMR.', 'One week, weekdays, no name required at the door beyond the order id. Local handoff.', 'local', 'local', '0.22', 1, 1, ADDR.moss, null, null, 'Local', '2026-12-08T10:00:00.000Z'],
    ['lst_bike', 'usr_night', 'City bicycle', 'Pickup only, sold as-is.', 'Commuter bicycle with lights. Meet locally after payment verifies. Escrow available.', 'local', 'local', '0.55', 1, 1, ADDR.night, null, null, 'Local pickup', '2026-12-07T10:00:00.000Z'],
    ['lst_vps', 'usr_moss', 'Anonymous VPS, one month', 'A small VPS billed in XMR.', 'One month of a small virtual server. Login details are sent in the order workspace after payment. No email required.', 'products', 'service', '0.18', 1, 0, ADDR.moss, null, null, null, '2026-12-06T10:00:00.000Z']
  ]

  for (const row of listings) {
    await db.run(
      `insert into listings (id, seller_id, title, summary, description, category, delivery_type, price_xmr, payment_direct, payment_escrow, xmr_address, status, auction_ends_at, digital_content, ships_from, created_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)`,
      row
    )
  }

  await db.run(
    `insert into orders (id, listing_id, buyer_id, seller_id, payment_mode, status, amount_xmr, pay_address, txid, sandbox, created_at, paid_at, fulfilled_at, completed_at)
     values (?, ?, ?, ?, 'direct', 'completed', ?, ?, ?, 1, ?, ?, ?, ?)`,
    [
      'ord_seed_review',
      'lst_guide',
      'usr_buyer',
      'usr_cairn',
      '0.080000000441',
      ADDR.cairn,
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      '2026-12-03T10:00:00.000Z',
      '2026-12-03T11:00:00.000Z',
      '2026-12-03T12:00:00.000Z',
      '2026-12-04T10:00:00.000Z'
    ]
  )

  await db.run('insert into reviews (id, order_id, listing_id, seller_id, buyer_id, rating, body, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)', [
    'rev_seed',
    'ord_seed_review',
    'lst_guide',
    'usr_cairn',
    'usr_buyer',
    5,
    'The guide arrived after the proof check. Clear and short.',
    '2026-12-04T10:00:00.000Z'
  ])

  for (const id of ['usr_seller', 'usr_oak', 'usr_night', 'usr_cairn', 'usr_signal', 'usr_moss']) {
    await db.run('insert into seller_pay (user_id, mode, webhook_secret, min_confirmations) values (?, ?, ?, 1)', [
      id,
      'proof',
      randomBytes(32).toString('hex')
    ])
  }
}

const DEMO_USERS = ['demo_buyer', 'demo_seller', 'demo_mediator', 'oak_privacy', 'nightferry', 'cairn_guides', 'signal_forge', 'moss_relay', 'northfen', 'quiet_ledger']

/** Rotate guessable demo secrets, and lock demo passwords when sandbox checkout is off. */
export async function hardenHostedAccounts(db: BazaarStore) {
  const secrets = await db.all<{ user_id: string; webhook_secret: string | null }>('select user_id, webhook_secret from seller_pay')
  for (const row of secrets) {
    if (!row.webhook_secret || row.webhook_secret.startsWith('demo-webhook-')) {
      await db.run('update seller_pay set webhook_secret = ? where user_id = ?', [randomBytes(32).toString('hex'), row.user_id])
    }
  }
  if (sandboxEnabled()) return
  for (const username of DEMO_USERS) {
    const user = await db.get<{ id: string; password_hash: string }>('select id, password_hash from users where username = ?', [username])
    if (user && verifyPassword('bazaar-demo', user.password_hash)) {
      await db.run('update users set password_hash = ? where id = ?', [hashPassword(randomBytes(24).toString('base64url')), user.id])
    }
  }
}
