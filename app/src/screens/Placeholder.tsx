import { useTranslation } from 'react-i18next'

/** Stand-in for a screen that a later increment builds (NEXT_STEPS.md, INC-1..6). */
export function Placeholder({ title, increment }: { title: string; increment: string }) {
  const { t } = useTranslation()
  return (
    <section className="card">
      <h1>{t(title)}</h1>
      <p className="muted">{t('placeholder', { increment })}</p>
    </section>
  )
}
