import { ComponentType } from 'react'
import { Chain } from '@tcswap/core'

type OpenDialog = (component: ComponentType<any>, props: { chain?: Chain }) => void

// The dialog, and the wallet packages it detects, load on this call. The homepage does not import them.
export function openConnectDialog(openDialog: OpenDialog, chain?: Chain) {
  return import('@/components/connect-wallet/connect-wallet').then(({ ConnectWallet }) => {
    openDialog(ConnectWallet, chain ? { chain } : {})
  })
}
