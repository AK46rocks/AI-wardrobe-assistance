import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { analysePhoto } from '@/lib/ai/clip'
import { cleanPhoto } from '@/lib/ai/cutout'
import { insertItem, uploadImage } from '@/lib/data'

const MAX_UPLOAD_BYTES = 9 * 1024 * 1024

/** Upload one photo: normalise it, tag it with CLIP + pixel colours, store image and tags. */
export async function POST(request: Request) {
  const form = await request.formData()
  const file = form.get('photo')
  if (!(file instanceof File)) return Response.json({ error: 'Send the image as "photo"' }, { status: 400 })
  if (file.size > MAX_UPLOAD_BYTES) return Response.json({ error: 'Photo is larger than 9 MB' }, { status: 413 })

  let jpeg: Buffer
  try {
    jpeg = await sharp(Buffer.from(await file.arrayBuffer()))
      .rotate() // respect phone EXIF orientation
      .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' }) // transparent PNGs get a white background
      .jpeg({ quality: 85 })
      .toBuffer()
  } catch {
    return Response.json({ error: 'Could not read this image. Use JPEG, PNG or WebP.' }, { status: 415 })
  }

  try {
    // Cut the garment out onto a white background (falls back to the original photo on any problem)
    jpeg = (await cleanPhoto(jpeg)).jpeg
    const tags = await analysePhoto(jpeg)
    const imagePath = `${randomUUID()}.jpg`
    await uploadImage(imagePath, jpeg)

    const { confidence, source, ...itemTags } = tags
    const item = await insertItem({ image_path: imagePath, ...itemTags })

    return Response.json({ item: { ...item, embedding: null }, confidence, source })
  } catch (error) {
    console.error('Upload failed', error)
    const message = error instanceof Error ? error.message : 'Upload failed'
    return Response.json({ error: message }, { status: 500 })
  }
}
