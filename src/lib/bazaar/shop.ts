import type { BazaarUser } from './auth'
import { sqlGet, sqlRun } from './db'
import { BazaarError, looksLikeSeed } from './http'
import { parseBannerImage, publicBannerImage } from './image'
import { PGP_IDENTITY_PROOF_MAX, verifyIdentityProof } from './pgp'

export async function saveBanner(userId: string, bannerUrl: string | null) {
  await sqlRun('update users set banner_url = ? where id = ?', [bannerUrl, userId])
}

export function parseBannerUpload(value: unknown): string | null {
  if (value == null || value === '') return null
  return parseBannerImage(value)
}

export async function updateShopProfile(
  user: BazaarUser,
  body: Record<string, unknown>
): Promise<{
  shippingPolicy: string
  pgpIdentityProof: string | null
  pgpProofVerified: boolean
  bannerUrl: string | null
}> {
  const current = await sqlGet<{
    shipping_policy: string | null
    pgp_identity_proof: string | null
    pgp_public_key: string | null
    banner_url: string | null
  }>('select shipping_policy, pgp_identity_proof, pgp_public_key, banner_url from users where id = ?', [user.id])
  if (!current) throw new BazaarError('Account not found.', 404)

  let shipping = current.shipping_policy ?? ''
  if (body.shippingPolicy !== undefined) {
    shipping = String(body.shippingPolicy ?? '').trim()
    if (shipping.length > 1000) throw new BazaarError('Shipping policy must be 1000 characters or fewer.', 400)
    if (shipping && looksLikeSeed(shipping)) throw new BazaarError('Do not paste a seed phrase or private key.', 400)
  }

  let proof = current.pgp_identity_proof
  let verified = false
  if (body.pgpIdentityProof !== undefined) {
    const raw = String(body.pgpIdentityProof ?? '').trim()
    if (!raw) {
      proof = null
    } else {
      if (raw.length > PGP_IDENTITY_PROOF_MAX) throw new BazaarError('PGP identity proof must be 4096 characters or fewer.', 400)
      if (looksLikeSeed(raw)) throw new BazaarError('Do not paste a seed phrase or private key.', 400)
      if (!current.pgp_public_key) throw new BazaarError('Link a PGP public key before saving an identity proof.', 400)
      verified = await verifyIdentityProof(current.pgp_public_key, raw)
      if (!verified) throw new BazaarError('The PGP identity proof could not be verified with your linked key.', 400)
      proof = raw.replaceAll('\r\n', '\n')
    }
  } else if (proof && current.pgp_public_key) {
    verified = await verifyIdentityProof(current.pgp_public_key, proof).catch(() => false)
  }

  await sqlRun('update users set shipping_policy = ?, pgp_identity_proof = ? where id = ?', [shipping || null, proof, user.id])
  return {
    shippingPolicy: shipping,
    pgpIdentityProof: proof,
    pgpProofVerified: Boolean(proof) && verified,
    bannerUrl: publicBannerImage(current.banner_url)
  }
}

export async function shopPublicFields(userId: string): Promise<{
  bannerUrl: string | null
  shippingPolicy: string
  pgpIdentityProof: string | null
  pgpProofVerified: boolean
}> {
  const row = await sqlGet<{
    banner_url: string | null
    shipping_policy: string | null
    pgp_identity_proof: string | null
    pgp_public_key: string | null
  }>('select banner_url, shipping_policy, pgp_identity_proof, pgp_public_key from users where id = ?', [userId])
  const proof = row?.pgp_identity_proof?.trim() || null
  let verified = false
  if (proof && row?.pgp_public_key) {
    verified = await verifyIdentityProof(row.pgp_public_key, proof).catch(() => false)
  }
  return {
    bannerUrl: publicBannerImage(row?.banner_url),
    shippingPolicy: String(row?.shipping_policy ?? ''),
    pgpIdentityProof: proof,
    pgpProofVerified: Boolean(proof) && verified
  }
}
