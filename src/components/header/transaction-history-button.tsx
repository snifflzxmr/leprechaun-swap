'use client'

import { useTranslations } from 'next-intl'
import { useDialog } from '@/components/global-dialog'
import { Icon } from '@/components/icons'
import { GenericButton } from '@/components/generic-button'
import { usePendingTransactions } from '@/store/transaction-store'

export const TransactionHistoryButton = () => {
  const t = useTranslations('header')
  const { openDialog } = useDialog()

  const pendingTransactions = usePendingTransactions()

  const onClick = () => {
    void import('@/components/header/transaction-history-dialog').then(({ TransactionHistoryDialog }) => {
      openDialog(TransactionHistoryDialog, {})
    })
  }

  return (
    <div className="relative">
      <GenericButton size="medium" className="hidden md:flex" onClick={onClick}>
        {t('history')}
      </GenericButton>
      <GenericButton size="medium" icon={<Icon name="clock" />} className="flex md:hidden" onClick={onClick} />

      {pendingTransactions.length > 0 && <div className="bg-green-default absolute top-0 right-0 -mr-1 size-3 rounded-full" />}
    </div>
  )
}
