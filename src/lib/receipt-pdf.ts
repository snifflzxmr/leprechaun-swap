// A one-page receipt written with the PDF built-in font. The bytes never leave
// the browser. No images, no embedded fonts, no network.

export type ReceiptPdfInput = {
  fromAsset: string
  fromAmount: string
  toAsset: string
  toAmount: string
  usdFrom?: string
  usdTo?: string
  fees?: string
  inbound?: string
  inboundUrl?: string
  outbound?: string
  outboundUrl?: string
  route?: string
  when: string
}

function escapePdf(text: string) {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
}

export function buildReceiptPdf(input: ReceiptPdfInput): Uint8Array {
  const lines = [
    'Leprechaun Swap receipt',
    'Generated on this device. Not stored.',
    '',
    `When: ${input.when}`,
    `From: ${input.fromAmount} ${input.fromAsset}${input.usdFrom ? ` (${input.usdFrom})` : ''}`,
    `To: ${input.toAmount} ${input.toAsset}${input.usdTo ? ` (${input.usdTo})` : ''}`,
    `Fees: ${input.fees || 'see the quote'}`,
    `Route: ${input.route || 'THORChain'}`,
    '',
    `Inbound: ${input.inbound || '—'}`,
    input.inboundUrl || '',
    `Outbound: ${input.outbound || '—'}`,
    input.outboundUrl || ''
  ].filter(line => line !== undefined)

  const body = ['BT', '/F1 12 Tf', '48 780 Td', '16 TL']
  lines.forEach((line, index) => {
    const text = `(${escapePdf(line.slice(0, 110))}) Tj`
    body.push(index === 0 ? text : `T* ${text}`)
  })
  body.push('ET')
  const stream = body.join('\n')

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  ]

  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  objects.forEach((object, index) => {
    offsets.push(pdf.length)
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`
  })
  const xref = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (let i = 1; i < offsets.length; i++) pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return new TextEncoder().encode(pdf)
}

export function downloadReceiptPdf(input: ReceiptPdfInput) {
  const bytes = buildReceiptPdf(input)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  const url = `data:application/pdf;base64,${btoa(binary)}`
  const link = document.createElement('a')
  link.href = url
  link.download = 'leprechaun-swap-receipt.pdf'
  link.click()
}
