import { getTranslations } from 'next-intl/server'

export default async function StatusHashLoading() {
  const t = await getTranslations('status')
  return (
    <p className="text-txt-med-contrast mt-6 text-sm" role="status">
      {t('looking')}
    </p>
  )
}
