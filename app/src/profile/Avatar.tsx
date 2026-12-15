import type { ReactNode } from 'react'
import { initial, type Avatar as AvatarId } from './profile'

// The profile picture (ADR-025): the owner's photo, a built-in avatar, or the name's first
// letter. Decorative where a name is shown beside it; the picture itself has no text.

const art: Record<AvatarId, ReactNode> = {
  wave: (
    <>
      <path d="M3 10c2-2 4-2 6 0s4 2 6 0 4-2 6 0" />
      <path d="M3 15c2-2 4-2 6 0s4 2 6 0 4-2 6 0" />
    </>
  ),
  drop: <path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z" />,
  fish: (
    <>
      <path d="M3 12c3-4 8-5 12-3l4-3v12l-4-3c-4 2-9 1-12-3Z" />
      <circle cx="8" cy="11" r="0.6" fill="currentColor" />
    </>
  ),
  star: <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  moon: <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />,
}

export function AvatarArt({ id, size }: { id: AvatarId; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {art[id]}
    </svg>
  )
}

/** The picture in a circle of `size` px. */
export function ProfilePicture({ photo, name, size }: { photo: string; name: string; size: number }) {
  const style = { inlineSize: size, blockSize: size, fontSize: size * 0.42 }
  if (photo.startsWith('data:image/jpeg;base64,')) {
    return <img className="profile-picture" src={photo} alt="" width={size} height={size} style={style} />
  }
  const id = photo.startsWith('avatar:') ? (photo.slice(7) as AvatarId) : null
  return (
    <span className="profile-picture" style={style} aria-hidden>
      {id && art[id] ? <AvatarArt id={id} size={size * 0.6} /> : initial(name) || <PersonArt size={size * 0.55} />}
    </span>
  )
}

function PersonArt({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </svg>
  )
}
