import 'server-only'
import { AutoModel, AutoProcessor, RawImage, type PreTrainedModel, type Processor } from '@huggingface/transformers'
import sharp from 'sharp'

/**
 * Turns a messy phone photo into a clean "catalogue" shot: the garment is cut out with a local
 * background-removal model (RMBG-1.4, ~45 MB, downloads once), put on pure white, cropped tight and centred.
 * Only the background changes, the garment keeps its real pixels so colours stay true.
 * Turn it off with CLEAN_PHOTOS=false. If anything goes wrong the original photo is used.
 */
const MODEL_ID = 'briaai/RMBG-1.4'
const CANVAS = 1024
const MARGIN = 0.07 // white space around the garment, as a share of the canvas

type Models = { model: PreTrainedModel; processor: Processor }
const globalForCutout = globalThis as unknown as { cutoutModels?: Promise<Models> }

export function cleanPhotosEnabled() {
  return process.env.CLEAN_PHOTOS !== 'false'
}

function loadModels(): Promise<Models> {
  globalForCutout.cutoutModels ??= (async () => {
    const [model, processor] = await Promise.all([
      AutoModel.from_pretrained(MODEL_ID, { dtype: 'q8' }),
      AutoProcessor.from_pretrained(MODEL_ID),
    ])
    return { model, processor }
  })().catch((error) => {
    globalForCutout.cutoutModels = undefined // allow a retry on the next upload
    throw error
  })
  return globalForCutout.cutoutModels
}

/** Foreground mask, one byte per pixel (255 = garment), same size as the photo. */
async function predictMask(jpeg: Buffer, width: number, height: number): Promise<Buffer> {
  const { model, processor } = await loadModels()
  const image = await RawImage.fromBlob(new Blob([new Uint8Array(jpeg)], { type: 'image/jpeg' }))
  const { pixel_values } = await processor(image)
  const { output } = await model({ input: pixel_values })
  const mask = await RawImage.fromTensor(output[0].mul(255).to('uint8')).resize(width, height)
  return Buffer.from(mask.data)
}

/**
 * Pure image maths (no model): paste the masked garment onto a white square canvas.
 * Returns null when the mask looks wrong (nothing found, or the whole photo), so the caller keeps the original.
 */
export async function composeOnWhite(jpeg: Buffer, mask: Buffer, width: number, height: number): Promise<Buffer | null> {
  // Slightly soften the mask edge so the cutout does not look jagged
  const soft = await sharp(mask, { raw: { width, height, channels: 1 } }).blur(1.2).toColourspace('b-w').raw().toBuffer()

  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  let covered = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (soft[y * width + x] > 128) {
        covered++
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  const share = covered / (width * height)
  if (maxX < 0 || share < 0.03 || share > 0.97) return null

  // Two passes: sharp applies joinChannel last, so attach the mask first, then crop and resize
  const rgb = await sharp(jpeg).removeAlpha().raw().toBuffer()
  const rgba = await sharp(rgb, { raw: { width, height, channels: 3 } })
    .joinChannel(soft, { raw: { width, height, channels: 1 } })
    .raw()
    .toBuffer()
  const inner = Math.round(CANVAS * (1 - 2 * MARGIN))
  const cutout = await sharp(rgba, { raw: { width, height, channels: 4 } })
    .extract({ left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 })
    .flatten({ background: '#ffffff' })
    .resize(inner, inner, { fit: 'inside' })
    .png()
    .toBuffer()

  return sharp({ create: { width: CANVAS, height: CANVAS, channels: 3, background: '#ffffff' } })
    .composite([{ input: cutout, gravity: 'centre' }])
    .jpeg({ quality: 90 })
    .toBuffer()
}

/** Cleans the photo, or returns the original if cutout is off, fails, or looks wrong. */
export async function cleanPhoto(jpeg: Buffer): Promise<{ jpeg: Buffer; cleaned: boolean }> {
  if (!cleanPhotosEnabled()) return { jpeg, cleaned: false }
  try {
    const { width, height } = await sharp(jpeg).metadata()
    if (!width || !height) return { jpeg, cleaned: false }
    const mask = await predictMask(jpeg, width, height)
    const clean = await composeOnWhite(jpeg, mask, width, height)
    return clean ? { jpeg: clean, cleaned: true } : { jpeg, cleaned: false }
  } catch (error) {
    console.warn('Photo cleanup failed, keeping the original:', error instanceof Error ? error.message : error)
    return { jpeg, cleaned: false }
  }
}
