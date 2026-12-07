import QRCode from 'qrcode'

// The deposit QR is the inbound address alone. The memo is not encoded: a
// wallet that scanned a payment URI would send without it, and the swap flow
// shows the memo beside the code for that reason.
export async function inboundQrSvg(address: string): Promise<string> {
  const svg = await QRCode.toString(address, {
    type: 'svg',
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#06110d', light: '#ffffff' }
  })
  return svg
    .replace(/<\?xml[^>]*>/g, '')
    .replace(/<!DOCTYPE[^>]*>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .trim()
}
