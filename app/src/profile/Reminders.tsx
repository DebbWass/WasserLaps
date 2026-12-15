import { useTranslation } from 'react-i18next'
import { dueReminders, localDate } from './profile'
import { useProfile } from './ProfileContext'

// Reminders at the top of the workout list when the app opens (CR-005, ADR-025): no push,
// no server. The app cannot change the watch, so each one says what to update on it.

function Cake() {
  return (
    <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 21h16v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2Z" />
      <path d="M4 16c1.5 1 3 1 4 0s2.5-1 4 0 3 1 4 0 2.5-1 4 0M12 11V7M12 4.5v-.5" />
    </svg>
  )
}

function Scale() {
  return (
    <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <path d="M8 9a5 5 0 0 1 8 0M12 9l1.5-2" />
    </svg>
  )
}

export function Reminders() {
  const { t } = useTranslation()
  const { profile, reminders, switches, answerReminders } = useProfile()
  if (!profile) return null
  const today = localDate(new Date())
  const due = dueReminders(profile, reminders, switches, today)
  if (!due.length) return null

  return (
    <div className="reminders">
      {due.map((r) =>
        r.kind === 'birthday' ? (
          <section key="birthday" className="card reminder" aria-labelledby="reminder-birthday">
            <span className="reminder-icon">
              <Cake />
            </span>
            <div>
              <h2 id="reminder-birthday" className="card-title">
                {t('reminders.birthdayTitle')}
              </h2>
              <p>{t('reminders.birthdayBody', { age: r.age })}</p>
              <div className="reminder-actions">
                <button type="button" className="button" onClick={() => answerReminders({ birthdayDone: r.year })}>
                  {t('reminders.done')}
                </button>
                <button type="button" className="button secondary" onClick={() => answerReminders({ birthdayLater: today })}>
                  {t('reminders.later')}
                </button>
              </div>
            </div>
          </section>
        ) : (
          <section key="weight" className="card reminder" aria-labelledby="reminder-weight">
            <span className="reminder-icon">
              <Scale />
            </span>
            <div>
              <h2 id="reminder-weight" className="card-title">
                {t('reminders.weightTitle')}
              </h2>
              <p>{t('reminders.weightBody')}</p>
              <div className="reminder-actions">
                <button type="button" className="button secondary" onClick={() => answerReminders({ weightMonth: r.month })}>
                  {t('reminders.gotIt')}
                </button>
              </div>
            </div>
          </section>
        ),
      )}
    </div>
  )
}
