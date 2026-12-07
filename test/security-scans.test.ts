import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { SECURITY_SCANS, securityScanCaption } from '../src/lib/security-scans.ts'

const footer = readFileSync(new URL('../src/components/footer/footer.tsx', import.meta.url), 'utf8')
const grades = readFileSync(new URL('../src/components/footer/scan-grades.tsx', import.meta.url), 'utf8')
const privacy = readFileSync(new URL('../src/app/privacy/page.tsx', import.meta.url), 'utf8')

test('scan grades and the checked date live in one constant', () => {
  assert.equal(SECURITY_SCANS.checked, 'Dec 2026')
  assert.deepEqual(
    SECURITY_SCANS.grades.map(scan => [scan.label, scan.grade, scan.href]),
    [
      ['Security Headers', 'A+', 'https://securityheaders.com/?q=https://www.leprechaunswap.io'],
      ['SSL Labs', 'A+', 'https://www.ssllabs.com/ssltest/analyze.html?d=www.leprechaunswap.io']
    ]
  )
  assert.equal(securityScanCaption(), 'Independent scans · checked Dec 2026 · click to verify live')
  assert.equal(JSON.stringify(SECURITY_SCANS).toLowerCase().includes('observatory'), false)
  assert.equal(JSON.stringify(SECURITY_SCANS).toLowerCase().includes('audit'), false)
})

test('the footer keeps the THORChain credit and links the badges out', () => {
  assert.match(footer, /Powered by THORChain/)
  assert.match(footer, /ScanGrades/)
  assert.match(grades, /target="_blank"/)
  assert.match(grades, /rel="noopener noreferrer"/)
  assert.equal(grades.includes('<img'), false)
  assert.equal(grades.includes('http'), false)
  assert.equal(grades.toLowerCase().includes('observatory'), false)
  assert.equal(grades.toLowerCase().includes('audit'), false)
  assert.match(privacy, /ScanGrades/)
  assert.match(privacy, /Public scans/)
})
