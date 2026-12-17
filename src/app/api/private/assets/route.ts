import { NextRequest, NextResponse } from 'next/server'
import { Chain, getChainConfig } from '@tcswap/core'
import { apiError, methodNotAllowed } from '@/lib/api-error'
import { CDN, publicCdnHeaders } from '@/lib/cdn-cache'
import { KycRipError, loadPrivateCatalogue } from '@/lib/kyc-rip'
import { rateLimit } from '@/lib/rate-limit'
import { isSameOrigin } from '@/lib/same-origin'
import { PRIVATE_PROVIDER } from '@/lib/private-provider'
import { isXmrChain } from '@/lib/xmr'
import { isZanoChain } from '@/lib/zano'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  if (!isSameOrigin(req)) {
    return apiError(403, 'forbidden', 'Cross-origin requests are not allowed', 'This endpoint only serves this site.')
  }
  const retryAfter = rateLimit(req, 'private-assets', 30)
  if (retryAfter !== null) {
    return apiError(429, 'rate_limited', 'Too many requests', `Retry after ${retryAfter} seconds.`, {
      'Retry-After': String(retryAfter)
    })
  }
  try {
    const catalogue = await loadPrivateCatalogue()
    const assets = catalogue.assets.flatMap(asset => {
      // XMR and ZANO are not SDK chains. The form treats their chain ids as "xmr" and "zano".
      const chainId = isXmrChain(asset.chain) ? 'xmr' : isZanoChain(asset.chain) ? 'zano' : getChainConfig(asset.chain as Chain).chainId
      if (!chainId) return []
      return [
        {
          address: asset.address,
          chain: asset.chain,
          chainId: String(chainId),
          decimals: asset.decimals,
          identifier: asset.identifier,
          logoURI: asset.logoURI,
          memo: asset.memo,
          name: asset.name,
          network: asset.network,
          providers: [PRIVATE_PROVIDER],
          ticker: asset.ticker
        }
      ]
    })
    return NextResponse.json(
      { assets, marks: catalogue.marks },
      { headers: publicCdnHeaders(CDN.privateAssets) }
    )
  } catch (error) {
    if (error instanceof KycRipError && error.status === 429) {
      return apiError(429, 'rate_limited', 'Too many requests', 'Try again in a moment.', {
        'Retry-After': String(error.retryAfter ?? 30)
      })
    }
    return apiError(502, 'upstream_unreachable', 'The private asset list is unavailable.', 'The other swap tabs still work.')
  }
}

const unsupported = methodNotAllowed(['GET'])
export const POST = unsupported
export const PUT = unsupported
export const PATCH = unsupported
export const DELETE = unsupported
