import { PHOTO_MAX } from './profile'

// The owner's own picture, made small in the browser before it is saved (ADR-025): a
// square cut from the middle, 192 × 192 px, as a JPEG data URL of a few dozen KB at most,
// kept in the user document (no Cloud Storage, CR-002).

const SIZE = 192

export class PhotoError extends Error {}

async function load(file: Blob): Promise<CanvasImageSource & { width: number; height: number }> {
  try {
    // Honours the camera's rotation, so a phone picture is not shown on its side.
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new PhotoError('unreadable')
  }
}

/** A small square JPEG of the picture, as a data URL; PhotoError when it cannot be read. */
export async function smallPhoto(file: Blob): Promise<string> {
  if (!file.type.startsWith('image/')) throw new PhotoError('not an image')
  const img = await load(file)
  const side = Math.min(img.width, img.height)
  if (!side) throw new PhotoError('empty')
  const canvas = document.createElement('canvas')
  canvas.width = SIZE
  canvas.height = SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new PhotoError('no canvas')
  // A white ground, so a transparent PNG does not turn black as a JPEG.
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, SIZE, SIZE)
  ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, SIZE, SIZE)
  for (const quality of [0.85, 0.7, 0.55, 0.4]) {
    const url = canvas.toDataURL('image/jpeg', quality)
    if (url.startsWith('data:image/jpeg;base64,') && url.length < PHOTO_MAX) return url
  }
  throw new PhotoError('too large')
}
