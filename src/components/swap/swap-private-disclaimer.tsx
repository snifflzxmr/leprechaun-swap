import { ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { Checkbox } from '@/components/ui/checkbox'
import { useIsPrivateSend, usePrivateSwapAcknowledged, useSetPrivateSwapAcknowledged } from '@/store/private-swap-store'

const externalLink = (href: string) => (chunks: ReactNode) => (
  <a className="underline" href={href} rel="noopener noreferrer" target="_blank">
    {chunks}
  </a>
)

// `send` overrides the swap form's mode, for the wallet Send dialog's Private Send tab.
export const SwapPrivateDisclaimer = ({ send }: { send?: boolean }) => {
  const t = useTranslations('swap.private')
  const acknowledged = usePrivateSwapAcknowledged()
  const setAcknowledged = useSetPrivateSwapAcknowledged()
  const isPrivateSend = useIsPrivateSend()
  const isSend = send ?? isPrivateSend

  return (
    <div className="rounded-15 text-txt-label-small space-y-2 border p-5 text-sm">
      <p>
        {t.rich(isSend ? 'disclaimerSend' : 'disclaimer', {
          link: externalLink('https://kyc.rip')
        })}
      </p>
      <p>
        <a className="underline" href="/guides">
          {t('guideLink')}
        </a>
      </p>
      <label className="flex cursor-pointer items-center gap-3 pt-1">
        <Checkbox className="size-5" checked={acknowledged} onCheckedChange={checked => setAcknowledged(checked === true)} />
        <span className="text-txt-high-contrast">
          {t.rich('acknowledge', {
            link: chunks => (
              <a className="underline" href="/terms">
                {chunks}
              </a>
            )
          })}
        </span>
      </label>
    </div>
  )
}
