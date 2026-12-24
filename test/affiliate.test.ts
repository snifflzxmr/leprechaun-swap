import assert from 'node:assert/strict'
import test from 'node:test'
import { affiliateForFamily, splitQuoteBodies } from '../src/lib/affiliate.ts'
import { MAYA_BTC_MEMO_LIMIT, memoByteLength, sanitizeMayaQuoteBody } from '../src/lib/maya-quote.ts'

const KEYS = ['AFFILIATE_THOR_NAME', 'AFFILIATE_THOR_BPS', 'AFFILIATE_MAYA_NAME', 'AFFILIATE_MAYA_BPS', 'AFFILIATE_NAME', 'AFFILIATE_BPS'] as const

function withAffiliateEnv(values: Partial<Record<(typeof KEYS)[number], string | undefined>>, run: () => void) {
  const previous = Object.fromEntries(KEYS.map(key => [key, process.env[key]])) as Record<(typeof KEYS)[number], string | undefined>
  for (const key of KEYS) {
    const next = values[key]
    if (next === undefined) delete process.env[key]
    else process.env[key] = next
  }
  try {
    run()
  } finally {
    for (const key of KEYS) {
      const value = previous[key]
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
}

test('THORChain quotes use lep and Maya quotes use lps', () => {
  withAffiliateEnv(
    {
      AFFILIATE_THOR_NAME: 'lep',
      AFFILIATE_THOR_BPS: '5',
      AFFILIATE_MAYA_NAME: 'lps',
      AFFILIATE_MAYA_BPS: '5'
    },
    () => {
      assert.deepEqual(affiliateForFamily('thor'), { affiliate: 'lep', affiliateFee: 5 })
      assert.deepEqual(affiliateForFamily('maya'), { affiliate: 'lps', affiliateFee: 5 })
      assert.equal(affiliateForFamily('private'), undefined)

      const bodies = splitQuoteBodies(
        {
          sellAsset: 'BTC.BTC',
          buyAsset: 'ETH.ETH',
          sellAmount: '0.01',
          affiliate: 'attacker',
          affiliateFee: 1000,
          providers: ['THORCHAIN', 'MAYACHAIN', 'THORCHAIN_STREAMING', 'MAYACHAIN_STREAMING']
        },
        true
      ) as Array<Record<string, unknown>>

      assert.equal(bodies.length, 2)
      const thor = bodies.find(body => (body.providers as string[]).includes('THORCHAIN'))
      const maya = bodies.find(body => (body.providers as string[]).includes('MAYACHAIN'))
      assert.equal(thor?.affiliate, 'lep')
      assert.equal(thor?.affiliateFee, 5)
      assert.equal(maya?.affiliate, 'lps')
      assert.equal(maya?.affiliateFee, 5)
      assert.equal(JSON.stringify(bodies).includes('attacker'), false)

      const sanitizedMaya = sanitizeMayaQuoteBody({
        ...maya,
        sellAsset: 'BTC.BTC',
        buyAsset: 'MAYA.CACAO',
        destinationAddress: 'maya10sy79jhw9hw9sqwdgu0k4mw4qawzl7czewzs47'
      }) as Record<string, unknown>
      assert.equal(sanitizedMaya.affiliate, 'lps')
      assert.equal(sanitizedMaya.affiliateFee, 5)

      const privately = splitQuoteBodies({ affiliate: 'attacker', affiliateFee: 50, providers: ['KYCRIP'] }, true) as Array<Record<string, unknown>>
      assert.equal('affiliate' in privately[0], false)
      assert.equal('affiliateFee' in privately[0], false)
    }
  )
})

test('routed hop quotes keep lep on THORChain and lps on Maya', () => {
  withAffiliateEnv(
    {
      AFFILIATE_THOR_NAME: 'lep',
      AFFILIATE_THOR_BPS: '5',
      AFFILIATE_MAYA_NAME: 'lps',
      AFFILIATE_MAYA_BPS: '5'
    },
    () => {
      const thorHop = splitQuoteBodies(
        { sellAsset: 'THOR.RUNE', buyAsset: 'BTC.BTC', sellAmount: '10', providers: ['THORCHAIN'] },
        true
      ) as Array<Record<string, unknown>>
      const mayaHop = splitQuoteBodies(
        { sellAsset: 'BTC.BTC', buyAsset: 'MAYA.CACAO', sellAmount: '0.01', providers: ['MAYACHAIN'] },
        true
      ) as Array<Record<string, unknown>>
      assert.equal(thorHop[0]?.affiliate, 'lep')
      assert.equal(mayaHop[0]?.affiliate, 'lps')

      const sanitized = sanitizeMayaQuoteBody({
        ...mayaHop[0],
        destinationAddress: 'maya10sy79jhw9hw9sqwdgu0k4mw4qawzl7czewzs47'
      }) as Record<string, unknown>
      assert.equal(sanitized.affiliate, 'lps')
      const memo = '=:c:maya10sy79jhw9hw9sqwdgu0k4mw4qawzl7czewzs47::lps:5'
      assert.equal(memoByteLength(memo) <= MAYA_BTC_MEMO_LIMIT, true)
    }
  )
})

test('an empty Maya pair leaves Maya quotes without an affiliate', () => {
  withAffiliateEnv(
    {
      AFFILIATE_THOR_NAME: 'lep',
      AFFILIATE_THOR_BPS: '5',
      AFFILIATE_MAYA_NAME: '',
      AFFILIATE_MAYA_BPS: ''
    },
    () => {
      assert.equal(affiliateForFamily('maya'), undefined)
      const bodies = splitQuoteBodies({ sellAsset: 'ETH.ETH', buyAsset: 'MAYA.CACAO', providers: ['MAYACHAIN'] }, true) as Array<
        Record<string, unknown>
      >
      assert.equal('affiliate' in bodies[0], false)
    }
  )
})
