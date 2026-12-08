import { useTranslation } from 'react-i18next'
import { usePrefs } from '../prefs/PrefsContext'
import type { LanguagePref, Theme } from '../prefs/prefs'

// SC-07, first part: language and theme only. The full screen (units, watch names, import,
// export, sign out, saved per user) is built in INC-2 and INC-6 after its wireframe is approved.
export function Settings() {
  const { t } = useTranslation()
  const { prefs, setPrefs } = usePrefs()

  const languages: { value: LanguagePref; label: string }[] = [
    { value: 'auto', label: t('settings.languageAuto') },
    { value: 'he', label: 'עברית' },
    { value: 'en', label: 'English' },
  ]
  const themes: { value: Theme; label: string }[] = [
    { value: 'dark', label: t('settings.themeDark') },
    { value: 'light', label: t('settings.themeLight') },
  ]

  return (
    <>
      <h1>{t('screen.settings')}</h1>
      <section className="card">
        <fieldset>
          <legend>{t('settings.language')}</legend>
          <div className="choices">
            {languages.map((l) => (
              <label key={l.value} lang={l.value === 'he' ? 'he' : l.value === 'en' ? 'en' : undefined}>
                <input
                  type="radio"
                  name="language"
                  value={l.value}
                  checked={prefs.language === l.value}
                  onChange={() => setPrefs({ language: l.value })}
                />
                {l.label}
              </label>
            ))}
          </div>
        </fieldset>
      </section>
      <section className="card">
        <fieldset>
          <legend>{t('settings.theme')}</legend>
          <div className="choices">
            {themes.map((x) => (
              <label key={x.value}>
                <input
                  type="radio"
                  name="theme"
                  value={x.value}
                  checked={prefs.theme === x.value}
                  onChange={() => setPrefs({ theme: x.value })}
                />
                {x.label}
              </label>
            ))}
          </div>
        </fieldset>
      </section>
    </>
  )
}
