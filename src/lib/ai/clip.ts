import 'server-only'
import {
  AutoProcessor,
  AutoTokenizer,
  CLIPTextModelWithProjection,
  CLIPVisionModelWithProjection,
  RawImage,
  type PreTrainedTokenizer,
  type Processor,
} from '@huggingface/transformers'
import { GARMENT_TYPES, PATTERN_PROMPTS, STYLE_PROMPTS, seasonsForWarmth, type GarmentType } from './catalogue'
import { extractColors } from './photo-colors'
import { geminiEnabled, tagWithGemini } from './gemini'
import type { Category, ItemColor, Pattern } from '../types'

/**
 * CLIP runs locally inside the Next.js server (onnxruntime), so tagging costs nothing.
 * The model (~150 MB, quantised) downloads from Hugging Face on the first upload and is cached after that.
 */
const MODEL_ID = 'Xenova/clip-vit-base-patch16'

type ClipModels = {
  processor: Processor
  tokenizer: PreTrainedTokenizer
  vision: CLIPVisionModelWithProjection
  text: CLIPTextModelWithProjection
}

// Keep one copy across hot reloads in dev
const globalForClip = globalThis as unknown as {
  clipModels?: Promise<ClipModels>
  labelEmbeddings?: Map<string, number[][]>
}

function loadModels(): Promise<ClipModels> {
  globalForClip.clipModels ??= (async () => {
    const [processor, tokenizer, vision, text] = await Promise.all([
      AutoProcessor.from_pretrained(MODEL_ID),
      AutoTokenizer.from_pretrained(MODEL_ID),
      CLIPVisionModelWithProjection.from_pretrained(MODEL_ID, { dtype: 'q8' }),
      CLIPTextModelWithProjection.from_pretrained(MODEL_ID, { dtype: 'q8' }),
    ])
    return { processor, tokenizer, vision, text }
  })()
  return globalForClip.clipModels
}

function normalise(vector: number[]): number[] {
  const norm = Math.hypot(...vector) || 1
  return vector.map((v) => v / norm)
}

function rows(data: Float32Array, width: number): number[][] {
  const out: number[][] = []
  for (let i = 0; i < data.length; i += width) out.push(normalise(Array.from(data.slice(i, i + width))))
  return out
}

/** 512-dim normalised CLIP embedding of the photo, used for style matching between items. */
export async function embedImage(jpeg: Buffer): Promise<number[]> {
  const { processor, vision } = await loadModels()
  const image = await RawImage.fromBlob(new Blob([new Uint8Array(jpeg)], { type: 'image/jpeg' }))
  const inputs = await processor(image)
  const { image_embeds } = await vision(inputs)
  return normalise(Array.from(image_embeds.data as Float32Array))
}

async function embedLabels(key: string, prompts: string[]): Promise<number[][]> {
  globalForClip.labelEmbeddings ??= new Map()
  const cached = globalForClip.labelEmbeddings.get(key)
  if (cached) return cached

  const { tokenizer, text } = await loadModels()
  const inputs = tokenizer(prompts, { padding: true, truncation: true })
  const { text_embeds } = await text(inputs)
  const embeddings = rows(text_embeds.data as Float32Array, text_embeds.dims[1])
  globalForClip.labelEmbeddings.set(key, embeddings)
  return embeddings
}

const dot = (a: number[], b: number[]) => a.reduce((sum, v, i) => sum + v * b[i], 0)

/** Zero-shot classification: returns label indexes sorted by CLIP probability. */
async function rank(imageEmbedding: number[], key: string, prompts: string[]) {
  const labels = await embedLabels(key, prompts)
  const logits = labels.map((label) => 100 * dot(imageEmbedding, label)) // CLIP's logit scale
  const max = Math.max(...logits)
  const exps = logits.map((l) => Math.exp(l - max))
  const sum = exps.reduce((a, b) => a + b, 0)
  return exps.map((e, index) => ({ index, probability: e / sum })).sort((a, b) => b.probability - a.probability)
}

/** Garment prompts: each garment is described by its label plus any aliases, in two photo styles, then averaged. */
function garmentPrompts(garment: GarmentType): string[] {
  return [garment.label, ...(garment.aka ?? [])].flatMap((name) => [
    `a photo of a ${name}`,
    `a ${name} laid flat, product photo`,
  ])
}

async function rankGarments(imageEmbedding: number[]) {
  globalForClip.labelEmbeddings ??= new Map()
  let averaged = globalForClip.labelEmbeddings.get('garment-avg')
  if (!averaged) {
    const prompts = GARMENT_TYPES.map(garmentPrompts)
    const flat = await embedLabels('garment-all', prompts.flat())
    let offset = 0
    averaged = prompts.map((group) => {
      const vectors = flat.slice(offset, offset + group.length)
      offset += group.length
      return normalise(vectors[0].map((_, i) => vectors.reduce((sum, v) => sum + v[i], 0) / vectors.length))
    })
    globalForClip.labelEmbeddings.set('garment-avg', averaged)
  }
  const logits = averaged.map((label) => 100 * dot(imageEmbedding, label))
  const max = Math.max(...logits)
  const exps = logits.map((l) => Math.exp(l - max))
  const sum = exps.reduce((a, b) => a + b, 0)
  return exps.map((e, index) => ({ index, probability: e / sum })).sort((a, b) => b.probability - a.probability)
}

export type AutoTags = {
  category: Category
  subcategory: string
  colors: ItemColor[]
  pattern: Pattern
  formality: number
  warmth: number
  seasons: string[]
  style_tags: string[]
  description: string
  embedding: number[]
  confidence: number // how sure the tagger was about the garment type, 0-1
  source: 'gemini' | 'clip'
}

/**
 * Everything the app knows about a new photo.
 * The CLIP embedding is always computed locally (used for style matching).
 * Tags come from Gemini when GEMINI_API_KEY is set, otherwise (or if Gemini fails) from local CLIP.
 */
export async function analysePhoto(jpeg: Buffer): Promise<AutoTags> {
  if (geminiEnabled()) {
    const [embedding, gemini] = await Promise.all([
      embedImage(jpeg),
      tagWithGemini(jpeg).catch((error: unknown) => {
        console.warn('Gemini tagging failed, falling back to CLIP:', error instanceof Error ? error.message : error)
        return null
      }),
    ])
    if (gemini) {
      const colors = gemini.colors.length > 0 ? gemini.colors : await extractColors(jpeg)
      return { ...gemini, colors, embedding, confidence: 1, source: 'gemini' }
    }
    return clipTags(jpeg, embedding)
  }
  return clipTags(jpeg, await embedImage(jpeg))
}

/** Free, fully local tagging with CLIP zero-shot + pixel colours. */
async function clipTags(jpeg: Buffer, embedding: number[]): Promise<AutoTags> {
  const colors = await extractColors(jpeg)

  const garmentRanking = await rankGarments(embedding)
  const garment: GarmentType = GARMENT_TYPES[garmentRanking[0].index]

  const patternKeys = Object.keys(PATTERN_PROMPTS) as (keyof typeof PATTERN_PROMPTS)[]
  const patternRanking = await rank(embedding, 'pattern', Object.values(PATTERN_PROMPTS))
  const pattern = patternKeys[patternRanking[0].index]

  const styleKeys = Object.keys(STYLE_PROMPTS)
  const styleRanking = await rank(embedding, 'style', Object.values(STYLE_PROMPTS))
  const style_tags = styleRanking.slice(0, 2).map((r) => styleKeys[r.index])

  return {
    category: garment.category,
    subcategory: garment.label,
    colors,
    pattern,
    formality: garment.formality,
    warmth: garment.warmth,
    seasons: seasonsForWarmth(garment.warmth),
    style_tags,
    description: `${colors[0]?.name ?? ''} ${garment.label}`.trim(),
    embedding,
    confidence: garmentRanking[0].probability,
    source: 'clip',
  }
}
