export async function encryptInBrowser(plaintext: string, recipientKey: string, senderKey: string | null): Promise<string> {
  const openpgp = await import('openpgp')
  const keys = [await openpgp.readKey({ armoredKey: recipientKey })]
  if (senderKey) keys.push(await openpgp.readKey({ armoredKey: senderKey }))
  const encrypted = await openpgp.encrypt({
    message: await openpgp.createMessage({ text: plaintext }),
    encryptionKeys: keys,
    format: 'armored'
  })
  return String(encrypted)
}

export function looksLikePgpCiphertext(value: string): boolean {
  return value.includes('-----BEGIN PGP MESSAGE-----') && value.includes('-----END PGP MESSAGE-----')
}
