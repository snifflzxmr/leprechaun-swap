import { useQuery } from '@tanstack/react-query'
import { useBlockTimeMs, useThorNetworkQuery } from '@/hooks/use-block-time'
import { getThorLastBlock } from '@/lib/thorchain-api'

export const useThorNetwork = () => {
  const { data: network } = useThorNetworkQuery()
  const blockTimeMs = useBlockTimeMs()

  const { data: lastBlock } = useQuery({
    queryKey: ['thor-lastblock'],
    queryFn: getThorLastBlock,
    refetchOnWindowFocus: false,
    staleTime: 30 * 1000
  })

  // Fees are returned in 1e8 units (tor). Fall back to documented defaults.
  // tns_fee_per_block_rune is the fee for one block at block_time_ms, so a
  // registration that counts blocks with that same interval pays for the
  // expiry the chain will record.
  const registerFeeRune = (Number(network?.tns_register_fee_rune) || 1_000_000_000) / 1e8
  const feePerBlockRune = (Number(network?.tns_fee_per_block_rune) || 20) / 1e8

  return {
    currentBlock: lastBlock ?? 0,
    registerFeeRune,
    feePerBlockRune,
    blockTimeMs
  }
}
