/** Shrinks a photo in the browser before upload (phone photos are often 4-10 MB). */
export function isHeic(file: File): boolean {
  return /image\/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name)
}

/** Safari decodes HEIC natively; Chrome and Firefox do not, so convert to JPEG in the browser first. */
async function decode(file: File): Promise<ImageBitmap> {
  const options = { imageOrientation: 'from-image' } as const
  if (!isHeic(file)) return createImageBitmap(file, options)
  try {
    return await createImageBitmap(file, options)
  } catch {
    const { heicTo } = await import('heic-to')
    const jpeg = await heicTo({ blob: file, type: 'image/jpeg', quality: 0.9 })
    return createImageBitmap(jpeg, options)
  }
}

export async function resizeForUpload(file: File, maxSide = 1600): Promise<Blob> {
  const bitmap = await decode(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const width = Math.round(bitmap.width * scale)
  const height = Math.round(bitmap.height * scale)

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return file
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ?? file), 'image/jpeg', 0.88))
}
