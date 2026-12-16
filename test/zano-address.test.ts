import assert from 'node:assert/strict'
import test from 'node:test'
import { exactCoinAmount, showZanoAmount, ZANO_DECIMALS } from '../src/lib/zano.ts'
import { encodeZanoAddress, isValidZanoAddress, privateZanoAddressError, zanoAddressKind } from '../src/lib/zano-address.ts'
import { zanoPaymentUri } from '../src/lib/zano-deposit.ts'

// Published mainnet examples.
// Standard and integrated: docs.zano.org split_integrated_address.
const STANDARD = 'ZxBvJDuQjMG9R2j4WnYUhBYNrwZPwuyXrC7FHdVmWqaESgowDvgfWtiXeNGu8Px9B24pkmjsA39fzSSiEQG1ekB225ZnrMTBp'
const INTEGRATED = 'iZ2EMyPD7g28hgBfboZeCENaYrHBYZ1bLFi5cgWvn4WJLaxfgs4kqG6cJi9ai2zrXWSCpsvRXit14gKjeijx6YPCLJEv6Fx4rVm1hdAGQFis'
// Deeplink example: docs.zano.org/docs/use/deeplinks.
const DEEPLINK = 'ZxCkvE7zhS6JuFE5neAaTtcY8PUT2CwfLZJQWP32jrELB1Vg9oSJyGJDyRWurqX6SXSqxjGz2yrAKaMqmxDa7E8313igosBVT'
// Wallet crate example.
const CRATE = 'ZxD5aoLDPTdcaRx4uCpyW4XiLfEXejepAVz8cSY2fwHNEiJNu6NmpBBDLGTJzCsUvn3acCVDVDPMV8yQXdPooAp338Se7AxeH'
// Published donation address (blog.zano.org, 2023-03-09). Auxiliary form, prefix aZx.
const DONATION = 'aZxb2bLXCkKecJgLCGYnYAgMNbBBDzVMf6ESokT4fyGRSxN1WeJN3yg9pCMSpNRpBXi5tJi9ozJKCKgtiy5ghk8aG1e5AUaCm77'

const keys = () => ({
  spend: Uint8Array.from({ length: 32 }, (_, i) => i + 1),
  view: Uint8Array.from({ length: 32 }, (_, i) => 200 - i)
})

test('published Zano addresses match the documented prefixes and lengths', () => {
  assert.equal(STANDARD.length, 97)
  assert.equal(zanoAddressKind(STANDARD), 'standard')
  assert.equal(DEEPLINK.startsWith('Zx'), true)
  assert.equal(zanoAddressKind(DEEPLINK), 'standard')
  assert.equal(CRATE.startsWith('Zx'), true)
  assert.equal(zanoAddressKind(CRATE), 'standard')

  assert.equal(INTEGRATED.length, 108)
  assert.equal(INTEGRATED.startsWith('iZ'), true)
  assert.equal(zanoAddressKind(INTEGRATED), 'integrated')

  assert.equal(DONATION.length, 99)
  assert.equal(DONATION.startsWith('aZx'), true)
  assert.equal(zanoAddressKind(DONATION), 'auxiliary')
  assert.equal(privateZanoAddressError(DONATION), null)
})

test('every mainnet prefix round-trips, and garbage does not', () => {
  const { spend, view } = keys()
  const paymentId = Uint8Array.from([0x1d, 0xfe, 0x5a, 0x88, 0xff, 0x9e, 0xff, 0xb3])

  const standard = encodeZanoAddress({ spend, view })
  assert.equal(standard.startsWith('Zx'), true)
  assert.equal(zanoAddressKind(standard), 'standard')

  const flagged = encodeZanoAddress({ spend, view, flags: 0x02 })
  assert.equal(flagged.startsWith('Zx'), true)
  assert.equal(zanoAddressKind(flagged), 'standard')

  const integrated = encodeZanoAddress({ spend, view, paymentId })
  assert.equal(integrated.startsWith('iZ'), true)
  assert.equal(zanoAddressKind(integrated), 'integrated')

  const integratedV2 = encodeZanoAddress({ spend, view, flags: 0x02, paymentId })
  assert.equal(integratedV2.startsWith('iZ'), true)
  assert.equal(zanoAddressKind(integratedV2), 'integratedV2')

  const auxiliary = encodeZanoAddress({ spend, view, flags: 0x01 })
  assert.equal(auxiliary.startsWith('aZx'), true)
  assert.equal(zanoAddressKind(auxiliary), 'auxiliary')

  const auxiliaryIntegrated = encodeZanoAddress({ spend, view, flags: 0x01, paymentId })
  assert.equal(auxiliaryIntegrated.startsWith('aiZ'), true)
  assert.equal(zanoAddressKind(auxiliaryIntegrated), 'auxiliaryIntegrated')

  const longId = Uint8Array.from({ length: 128 }, (_, i) => i)
  const longest = encodeZanoAddress({ spend, view, paymentId: longId })
  assert.equal(isValidZanoAddress(longest), true)
  assert.equal(longest.length <= 275, true)

  assert.equal(isValidZanoAddress(STANDARD.slice(0, -1) + (STANDARD.endsWith('p') ? 'q' : 'p')), false)
  assert.equal(isValidZanoAddress('Zxnot-an-address'), false)
  assert.equal(isValidZanoAddress('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4'), false)
  assert.equal(isValidZanoAddress(''), false)
  assert.equal(isValidZanoAddress('gwZ' + 'A'.repeat(90)), false)
  assert.ok(privateZanoAddressError('not-a-zano-address'))
})

test('Zano amounts keep 12 fractional digits and reject a 13th', () => {
  assert.equal(ZANO_DECIMALS, 12)
  const full = '210.072986123456'
  assert.equal(exactCoinAmount(full, ZANO_DECIMALS), full)
  assert.equal(showZanoAmount('210.072986000000'), '210.072986')
  assert.equal(exactCoinAmount('210.0729861234567', ZANO_DECIMALS), null)
  assert.equal(exactCoinAmount('0', ZANO_DECIMALS), null)
  assert.equal(showZanoAmount('0.000000000001'), '0.000000000001')
})

test('the deposit link is the documented zano: send form', () => {
  assert.equal(
    zanoPaymentUri(STANDARD, '100.5'),
    `zano:action=send&address=${STANDARD}&amount=100.5`
  )
})
