import 'server-only'
import { GoogleGenAI } from '@google/genai'
import { z } from 'zod'
import { seasonsForWarmth } from './catalogue'
import { hexToRgb, nameColor } from '../color'
import { CATEGORIES, PATTERNS, type Category, type ItemColor, type Pattern } from '../types'

/**
 * Optional, better tagging with Gemini (free tier works). Only used when GEMINI_API_KEY is set.
 * If it fails (no key, rate limit, network), the caller falls back to local CLIP tagging.
 */
export const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite'

const TagsSchema = z.object({
  category: z.enum(CATEGORIES),
  subcategory: z.string().describe('Short specific name in lowercase, e.g. "oxford shirt", "slim chinos", "white leather sneakers"'),
  colors: z
    .array(
      z.object({
        hex: z.string().describe('Hex colour of this part of the garment, e.g. "#1f2a44". Report the true shade: dark navy is blue-tinted (like #1f2a44), not black, so keep the blue tint'),
      }),
    )
    .describe('Main colours of the garment only (not the background), most dominant first, 1 to 3'),
  pattern: z.enum(PATTERNS),
  formality: z.number().int().describe('1 = loungewear or gym, 2 = casual, 3 = smart casual, 4 = business, 5 = formal'),
  warmth: z.number().int().describe('1 = very light summer piece, 3 = mid layer, 5 = heavy winter piece'),
  style_tags: z
    .array(z.string())
    .describe('2 or 3 lowercase style words from: minimal, classic, smart, streetwear, sporty, preppy, relaxed, bold'),
})

const PROMPT = `You are tagging one clothing item for a personal wardrobe app that builds outfits automatically.
Look only at the main garment. Ignore the background, hanger, floor or the person wearing it.
If several garments are visible, tag the most prominent one.
Use "accessory" for bags, belts, hats, scarves, watches and jewellery.
Judge formality by how the piece is normally worn, e.g. a plain white t-shirt is 2, an oxford shirt is 3, a blazer is 4.`

export type GeminiTags = {
  category: Category
  subcategory: string
  colors: ItemColor[]
  pattern: Pattern
  formality: number
  warmth: number
  seasons: string[]
  style_tags: string[]
  description: string
}

let client: GoogleGenAI | null = null

export function geminiEnabled() {
  return Boolean(process.env.GEMINI_API_KEY)
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(value)))

export async function tagWithGemini(jpeg: Buffer): Promise<GeminiTags> {
  client ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })

  const response = await client.models.generateContent({
    model: GEMINI_MODEL,
    contents: [
      {
        role: 'user',
        parts: [{ inlineData: { mimeType: 'image/jpeg', data: jpeg.toString('base64') } }, { text: PROMPT }],
      },
    ],
    config: {
      responseMimeType: 'application/json',
      responseJsonSchema: z.toJSONSchema(TagsSchema),
      temperature: 0,
    },
  })

  const parsed = TagsSchema.safeParse(JSON.parse(response.text ?? '{}'))
  if (!parsed.success) throw new Error(`Gemini returned unexpected tags: ${parsed.error.issues[0]?.message}`)
  const tags = parsed.data

  // Snap colours to the app palette so names and the neutral flag stay consistent with the editor
  const colors: ItemColor[] = []
  for (const { hex } of tags.colors) {
    if (!/^#?[0-9a-fA-F]{6}$/.test(hex.trim())) continue
    const named = nameColor(hexToRgb(hex.trim()))
    if (!colors.some((c) => c.name === named.name)) colors.push(named)
  }

  const warmth = clamp(tags.warmth, 1, 5)
  const subcategory = tags.subcategory.toLowerCase().trim()
  return {
    category: tags.category,
    subcategory,
    colors: colors.slice(0, 3),
    pattern: tags.pattern,
    formality: clamp(tags.formality, 1, 5),
    warmth,
    seasons: seasonsForWarmth(warmth),
    style_tags: tags.style_tags.map((t) => t.toLowerCase().trim()).filter(Boolean).slice(0, 3),
    description: `${colors[0]?.name ?? ''} ${subcategory}`.trim(),
  }
}
