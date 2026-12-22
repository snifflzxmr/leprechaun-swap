import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import {
  OBSERVATORY_API,
  OBSERVATORY_CACHE_MS,
  OBSERVATORY_FALLBACK,
  OBSERVATORY_HREF,
  SECURITY_SCANS,
  getObservatoryGrade,
  isObservatoryAnalyzeUrl,
  observatoryGrade,
  resetObservatoryGradeCache,
  securityScanBadges,
  securityScanCaption
} from '../src/lib/security-scans.ts'

const footer = readFileSync(new URL('../src/components/footer/footer.tsx', import.meta.url), 'utf8')
const grades = readFileSync(new URL('../src/components/footer/scan-grades.tsx', import.meta.url), 'utf8')
const privacy = readFileSync(new URL('../src/app/privacy/page.tsx', import.meta.url), 'utf8')
const headers = readFileSync(new URL('../src/lib/security-headers.ts', import.meta.url), 'utf8')
const nojs = readFileSync(new URL('../src/lib/nojs/html.ts', import.meta.url), 'utf8')

function documentHosts(html: string): string[] {
  const hosts: string[] = []
  for (const match of html.matchAll(/https:\/\/[^\s"'<>]+/g)) {
    try {
      hosts.push(new URL(match[0]).hostname)
    } catch {
      // A truncated match is not a host we would request.
    }
  }
  return hosts
}

const MISS_MS = 15 * 60 * 1000

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

test('scan grades and the checked date live in one constant', () => {
  assert.equal(SECURITY_SCANS.checked, 'Dec 2026')
  assert.deepEqual(
    SECURITY_SCANS.grades.map(scan => [scan.label, scan.grade, scan.href]),
    [
      ['Security Headers', 'A+', 'https://securityheaders.com/?q=https://www.leprechaunswap.io'],
      ['SSL Labs', 'A+', 'https://www.ssllabs.com/ssltest/analyze.html?d=www.leprechaunswap.io']
    ]
  )
  assert.equal(securityScanCaption(), 'Independent scans · checked Dec 2026 · Observatory is a live security headers scan')
  assert.equal(JSON.stringify(SECURITY_SCANS).toLowerCase().includes('observatory'), false)
  assert.equal(JSON.stringify(SECURITY_SCANS).toLowerCase().includes('audit'), false)
})

test('the observatory badge is text, links out, and is not a stored letter', () => {
  assert.equal(OBSERVATORY_HREF, 'https://developer.mozilla.org/en-US/observatory/analyze?host=www.leprechaunswap.io')
  assert.equal(OBSERVATORY_API, 'https://observatory-api.mdn.mozilla.net/api/v2/analyze?host=www.leprechaunswap.io')
  const hidden = securityScanBadges(null)
  const live = securityScanBadges('A+')
  const observatory = live.find(scan => scan.id === 'mozilla-observatory')
  const fallback = hidden.find(scan => scan.id === 'mozilla-observatory')
  assert.ok(observatory)
  assert.equal(observatory?.label, 'Mozilla Observatory')
  assert.equal(observatory?.href, OBSERVATORY_HREF)
  assert.equal(observatory?.score, 'A+')
  assert.equal(observatory?.pending, false)
  assert.match(observatory?.name ?? '', /security headers scan/)
  assert.equal(fallback?.score, OBSERVATORY_FALLBACK)
  assert.equal(fallback?.pending, true)
  assert.equal(securityScanBadges('excellent').find(scan => scan.id === 'mozilla-observatory')?.score, OBSERVATORY_FALLBACK)
  assert.equal(JSON.stringify(live).toLowerCase().includes('audit'), false)
  assert.equal(live.some(scan => scan.href.endsWith('.svg') || scan.href.endsWith('.png')), false)
})

test('the analyze request is accepted only for the exact Mozilla API host', async () => {
  assert.equal(isObservatoryAnalyzeUrl(OBSERVATORY_API), true)
  const rejected = [
    'https://observatory-api.mdn.mozilla.net.evil.example/api/v2/analyze?host=www.leprechaunswap.io',
    'https://evil.example/observatory-api.mdn.mozilla.net/api/v2/analyze?host=www.leprechaunswap.io',
    'https://evil.example/?next=https://observatory-api.mdn.mozilla.net/api/v2/analyze?host=www.leprechaunswap.io',
    'http://observatory-api.mdn.mozilla.net/api/v2/analyze?host=www.leprechaunswap.io',
    'https://user:pass@observatory-api.mdn.mozilla.net/api/v2/analyze?host=www.leprechaunswap.io',
    'https://observatory-api.mdn.mozilla.net/api/v2/analyze?host=evil.example',
    'https://observatory-api.mdn.mozilla.net:8443/api/v2/analyze?host=www.leprechaunswap.io',
    'https://observatory-api.mdn.mozilla.net/api/v2/scan?host=www.leprechaunswap.io'
  ]
  for (const url of rejected) assert.equal(isObservatoryAnalyzeUrl(url), false, url)

  resetObservatoryGradeCache()
  try {
    let requested = ''
    const grade = await getObservatoryGrade({
      now: 10,
      fetch: async input => {
        requested = String(input)
        return {
          ok: true,
          url: 'https://observatory-api.mdn.mozilla.net.evil.example/api/v2/analyze?host=www.leprechaunswap.io',
          json: async () => ({ scan: { grade: 'A+' } })
        } as Response
      }
    })
    assert.equal(grade, null)
    assert.equal(requested, OBSERVATORY_API)
    assert.equal(isObservatoryAnalyzeUrl(requested), true)
  } finally {
    resetObservatoryGradeCache()
  }
})

test('the latest observatory scan wins over an older history row', () => {
  const live = {
    history: [
      { id: 1, scanned_at: '2026-12-06T23:35:30.111Z', grade: 'B+', score: 80 },
      { id: 2, scanned_at: '2026-12-09T06:17:50.543Z', grade: 'A+', score: 130 }
    ],
    scan: { id: 2, scanned_at: '2026-12-09T06:17:50.543Z', error: null, grade: 'A+', score: 130 }
  }
  assert.equal(observatoryGrade(live), 'A+')
  assert.equal(observatoryGrade({ scan: { grade: 'a-' } }), 'A-')
  assert.equal(observatoryGrade({ grade: 'B+' }), 'B+')
  assert.equal(
    observatoryGrade({
      history: [
        { grade: 'A+', scanned_at: '2026-12-01T00:00:00.000Z' },
        { grade: 'C', scanned_at: '2026-12-09T00:00:00.000Z' }
      ]
    }),
    'C'
  )
  assert.equal(observatoryGrade({ scan: { grade: 'A+', error: 'timeout' }, history: [{ grade: 'A+', scanned_at: '2026-12-09T00:00:00.000Z' }] }), null)
  assert.equal(observatoryGrade({ scan: { grade: 'excellent' } }), null)
  assert.equal(observatoryGrade({ scan: { grade: null } }), null)
  assert.equal(observatoryGrade(null), null)
  assert.equal(observatoryGrade('A+'), null)
})

test('a failed observatory read hides the letter and is not kept for a day', async () => {
  resetObservatoryGradeCache()
  try {
    let calls = 0
    let init: RequestInit | undefined
    let url = ''
    const fetchImpl: typeof fetch = async (input, options) => {
      calls += 1
      url = String(input)
      init = options
      await new Promise(resolve => setTimeout(resolve, 15))
      return jsonResponse({ scan: { grade: 'A+', error: null } })
    }
    const [first, second] = await Promise.all([
      getObservatoryGrade({ now: 1_000, fetch: fetchImpl }),
      getObservatoryGrade({ now: 1_000, fetch: fetchImpl })
    ])
    assert.equal(first, 'A+')
    assert.equal(second, 'A+')
    assert.equal(calls, 1)
    assert.equal(url, OBSERVATORY_API)
    assert.equal(init?.cache, 'no-store')
    assert.equal(init?.redirect, 'manual')
    assert.equal(init?.referrerPolicy, 'no-referrer')
    const sent = new Headers(init?.headers)
    assert.equal(sent.get('accept'), 'application/json')
    assert.equal(sent.get('cookie'), null)
    assert.equal(sent.has('authorization'), false)
    assert.equal(sent.get('user-agent'), 'LeprechaunSwap/observatory')

    const stale = await getObservatoryGrade({
      now: 1_000 + OBSERVATORY_CACHE_MS - 1,
      fetch: async () => {
        calls += 1
        return jsonResponse({ scan: { grade: 'F' } })
      }
    })
    assert.equal(stale, 'A+')
    assert.equal(calls, 1)

    const refreshAt = 1_000 + OBSERVATORY_CACHE_MS
    const refreshed = await getObservatoryGrade({
      now: refreshAt,
      fetch: async () => jsonResponse({ scan: { grade: 'B' } })
    })
    assert.equal(refreshed, 'B')

    let misses = 0
    const miss: typeof fetch = async () => {
      misses += 1
      return new Response('nope', { status: 503 })
    }
    const missAt = refreshAt + OBSERVATORY_CACHE_MS
    assert.equal(await getObservatoryGrade({ now: missAt, fetch: miss }), null)
    assert.equal(await getObservatoryGrade({ now: missAt + MISS_MS - 1, fetch: miss }), null)
    assert.equal(misses, 1)
    assert.equal(await getObservatoryGrade({ now: missAt + MISS_MS, fetch: miss }), null)
    assert.equal(misses, 2)

    const redirectAt = missAt + MISS_MS * 2
    assert.equal(
      await getObservatoryGrade({
        now: redirectAt,
        fetch: async () => new Response('', { status: 302, headers: { location: 'https://example.invalid' } })
      }),
      null
    )
    assert.equal(
      await getObservatoryGrade({
        now: redirectAt + MISS_MS,
        fetch: async () => {
          throw new Error('offline')
        }
      }),
      null
    )
    assert.equal(securityScanBadges(null).find(scan => scan.id === 'mozilla-observatory')?.score, 'view scan')
  } finally {
    resetObservatoryGradeCache()
  }
})

test('the footer keeps the THORChain credit and links the badges out', () => {
  assert.match(footer, /Powered by THORChain/)
  assert.match(footer, /Created on/)
  assert.match(footer, /CannabisLeaf/)
  assert.match(footer, /footer-created-leaf/)
  assert.match(footer, /ScanGrades/)
  assert.match(grades, /getObservatoryGrade/)
  assert.match(grades, /target="_blank"/)
  assert.match(grades, /rel="noopener noreferrer"/)
  assert.equal(grades.includes("'use client'"), false)
  assert.equal(grades.includes('<img'), false)
  assert.equal(grades.includes('http'), false)
  assert.equal(documentHosts(grades).some(host => host === 'observatory-api.mdn.mozilla.net'), false)
  assert.equal(grades.toLowerCase().includes('audit'), false)
  assert.equal(privacy.toLowerCase().includes('audit'), false)
  assert.match(privacy, /ScanGrades/)
  assert.match(privacy, /Public scans/)
  assert.match(privacy, /security headers scan/)
  assert.match(privacy, /view scan/)
  assert.match(privacy, /does not contact Mozilla/)
  assert.equal(headers.includes('observatory'), false)
  assert.match(nojs, /Powered by/)
  assert.match(nojs, /THORChain/)
  assert.match(nojs, /Created on/)
  assert.match(nojs, /class="created"/)
  assert.match(nojs, /security headers scan/)
  assert.match(nojs, /rel="noopener noreferrer"/)
  assert.equal(nojs.toLowerCase().includes('audit'), false)
  assert.equal(nojs.includes('<script'), false)
})
