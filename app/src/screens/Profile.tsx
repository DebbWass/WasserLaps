import { useState, type ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { AvatarArt, ProfilePicture } from '../profile/Avatar'
import { smallPhoto } from '../profile/photo'
import { ageOn, AVATARS, isDate, localDate, NAME_MAX, type Profile as ProfileData } from '../profile/profile'
import { useProfile } from '../profile/ProfileContext'
import { ChevronStart } from '../ui/icons'

// SC-09 Profile (CR-005, wireframe approved 2026-12-15, ADR-025): name, photo or avatar,
// birth date and the age worked out from it. Everything is saved at once, no save button.
// The values the watch keeps (weight, sex, wrist) come in part 2, after TASK-041.

function Photo({ profile }: { profile: ProfileData }) {
  const { t } = useTranslation()
  const { setProfile } = useProfile()
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle')

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // the same file can be chosen again
    if (!file) return
    setState('busy')
    try {
      setProfile({ photo: await smallPhoto(file) })
      setState('idle')
      setOpen(false)
    } catch {
      setState('failed')
    }
  }

  return (
    <div className="profile-photo">
      <ProfilePicture photo={profile.photo} name={profile.name} size={96} />
      <div className="profile-photo-actions">
        <button type="button" className="button secondary" aria-expanded={open} aria-controls="photo-choices" onClick={() => setOpen(!open)}>
          {t('profile.changePhoto')}
        </button>
      </div>
      {open && (
        <div id="photo-choices" className="photo-choices">
          <label className="button secondary file-button" aria-busy={state === 'busy'}>
            {state === 'busy' ? t('profile.photoBusy') : t('profile.photoFromDevice')}
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => void pick(e)} disabled={state === 'busy'} />
          </label>
          {state === 'failed' && (
            <p className="bad" role="alert">
              {t('profile.photoFailed')}
            </p>
          )}
          <p className="muted">{t('profile.orAvatar')}</p>
          <div className="avatar-choices">
            {AVATARS.map((id) => (
              <button
                key={id}
                type="button"
                className="avatar-choice"
                aria-pressed={profile.photo === `avatar:${id}`}
                aria-label={t(`profile.avatar.${id}`)}
                onClick={() => {
                  setProfile({ photo: `avatar:${id}` })
                  setState('idle')
                  setOpen(false)
                }}
              >
                <AvatarArt id={id} size={28} />
              </button>
            ))}
          </div>
          {profile.photo && (
            <button
              type="button"
              className="link"
              onClick={() => {
                setProfile({ photo: '' })
                setOpen(false)
              }}
            >
              {t('profile.removePhoto')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function Details({ profile }: { profile: ProfileData }) {
  const { t } = useTranslation()
  const { setProfile } = useProfile()
  const [name, setName] = useState(profile.name)
  const [birth, setBirth] = useState(profile.birthDate)
  const today = localDate(new Date())
  const future = birth !== '' && birth > today

  function changeBirth(value: string) {
    setBirth(value)
    // Typed by hand, the year passes through 0001, 0019, 0198 on its way: those are not saved.
    if (value === '' || (isDate(value) && value >= '1900-01-01' && value <= today)) {
      if (value !== profile.birthDate) setProfile({ birthDate: value })
    }
  }

  return (
    <section className="card">
      <label className="field">
        {t('profile.name')}
        <input
          type="text"
          maxLength={NAME_MAX}
          autoComplete="nickname"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => {
            const v = name.trim()
            setName(v)
            if (v !== profile.name) setProfile({ name: v })
          }}
        />
      </label>
      <label className="field">
        {t('profile.birthDate')}
        <input
          type="date"
          min="1900-01-01"
          max={today}
          value={birth}
          aria-invalid={future}
          aria-describedby={future ? 'birth-error' : undefined}
          onChange={(e) => changeBirth(e.target.value)}
        />
      </label>
      {future && (
        <p id="birth-error" className="bad" role="alert">
          {t('profile.birthFuture')}
        </p>
      )}
      {profile.birthDate && (
        <p className="profile-age">
          {t('profile.age')} <strong>{ageOn(profile.birthDate, today)}</strong>
        </p>
      )}
      <p className="muted hint">{t('profile.private')}</p>
    </section>
  )
}

export function Profile() {
  const { t } = useTranslation()
  const { profile } = useProfile()
  return (
    <>
      <Link to="/settings" className="back-link">
        <ChevronStart size={20} /> {t('screen.settings')}
      </Link>
      <h1>{t('screen.profile')}</h1>
      {profile ? (
        <div className="profile">
          <Photo profile={profile} />
          <Details profile={profile} />
        </div>
      ) : (
        <p className="muted" aria-busy="true">
          {t('profile.loading')}
        </p>
      )}
    </>
  )
}
