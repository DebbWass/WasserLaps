import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useFormat } from '../workouts/useFormat'
import { dueReminders, localDate } from './profile'
import { useProfile } from './ProfileContext'
import type { Field, WatchValues } from './watch'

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

function Watch() {
  return (
    <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="6" y="6" width="12" height="12" rx="3" />
      <path d="M9 6l1-3h4l1 3M9 18l1 3h4l1-3M12 9.5V12l1.5 1.5" />
    </svg>
  )
}

/** One reminder card: icon, title, text and its buttons. */
function Card({ id, icon, title, children, actions }: { id: string; icon: ReactNode; title: string; children: ReactNode; actions: ReactNode }) {
  return (
    <section className="card reminder" aria-labelledby={`reminder-${id}`}>
      <span className="reminder-icon">{icon}</span>
      <div>
        <h2 id={`reminder-${id}`} className="card-title">
          {title}
        </h2>
        <p>{children}</p>
        <div className="reminder-actions">{actions}</div>
      </div>
    </section>
  )
}

export function Reminders() {
  const { t } = useTranslation()
  const f = useFormat()
  const { profile, reminders, switches, watches, answerReminders } = useProfile()
  if (!profile) return null
  const today = localDate(new Date())
  const due = dueReminders(profile, reminders, switches, today, watches)
  if (!due.length) return null

  const value = (field: Field, v: WatchValues) =>
    t(`reminders.field.${field}`, {
      value: field === 'weight' ? f.weight(v.weight, v.weightUnit) : field === 'age' ? v.age : t(`profile.watch.${field === 'sex' ? v.sex : v.wrist}`),
    })
  const values = (fields: Field[], v: WatchValues) => fields.map((field) => value(field, v)).join(t('reminders.and'))
  const doneLater = (done: () => void, later: () => void) => (
    <>
      <button type="button" className="button" onClick={done}>
        {t('reminders.done')}
      </button>
      <button type="button" className="button secondary" onClick={later}>
        {t('reminders.later')}
      </button>
    </>
  )

  return (
    <div className="reminders">
      {due.map((r) =>
        r.kind === 'age' ? (
          <Card
            key="age"
            id="age"
            icon={<Watch />}
            title={t('reminders.ageTitle')}
            actions={doneLater(
              () => answerReminders({ ageDone: r.readAt }),
              () => answerReminders({ ageLater: today }),
            )}
          >
            {t('reminders.ageBody', { watchAge: r.watchAge, age: r.age })}
          </Card>
        ) : r.kind === 'watches' ? (
          <Card
            key="watches"
            id="watches"
            icon={<Watch />}
            title={t('reminders.watchesTitle')}
            actions={doneLater(
              () => answerReminders({ watchesDone: r.readAt }),
              () => answerReminders({ watchesLater: today }),
            )}
          >
            {t('reminders.watchesBody', { watch: f.watch(r.deviceId), other: values(r.fields, r.values), current: values(r.fields, r.current) })}
          </Card>
        ) : r.kind === 'birthday' ? (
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
