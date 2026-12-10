/**
 * Outfit engine. Pure functions, no I/O, so it is easy to test and tweak.
 *
 * 1. Rules decide which combinations are valid (one top + bottom or a dress, shoes,
 *    outerwear when it is cold, formality close to the occasion, at most one loud pattern).
 * 2. Every valid outfit gets a score from colour harmony, style similarity (CLIP embeddings
 *    and style tags), formality fit, warmth for the weather, freshness, and your past feedback.
 * 3. The best ones are picked so that suggestions are not five copies of the same outfit.
 */
import { hexToHsl, hueDistance } from '../color'
import { OCCASIONS, type FeedbackRow, type Item, type Occasion, type Outfit, type ScoreBreakdown } from '../types'

export const WEIGHTS = {
  color: 0.3,
  style: 0.25,
  formality: 0.2,
  warmth: 0.15,
  freshness: 0.1,
  feedback: 0.15, // added on top, can be negative
}

export type GenerateOptions = {
  occasion: Occasion
  temperature?: number | null // °C
  count?: number
  now?: Date
}

const PER_CATEGORY_CANDIDATES = 12
const DAY = 24 * 60 * 60 * 1000

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0)

export function warmthTarget(temperature: number): number {
  if (temperature < 5) return 5
  if (temperature < 10) return 4
  if (temperature < 15) return 3
  if (temperature < 21) return 2
  return 1
}

type OuterwearRule = 'required' | 'optional' | 'none'
function outerwearRule(temperature?: number | null): OuterwearRule {
  if (temperature == null) return 'optional'
  if (temperature < 12) return 'required'
  if (temperature < 20) return 'optional'
  return 'none'
}

function freshness(item: Item, now: Date): number {
  if (!item.last_worn_at) return 1
  const days = (now.getTime() - new Date(item.last_worn_at).getTime()) / DAY
  if (days < 2) return 0.3
  if (days < 7) return 0.7
  return 1
}

function formalityFit(item: Item, target: number): number {
  return clamp01(1 - Math.abs(item.formality - target) / 2)
}

// ---------- Colour ----------

function colorHarmony(items: Item[]): { score: number; note: string } {
  const primaries = items.map((item) => item.colors[0]).filter(Boolean)
  const accents = primaries.filter((c) => !c.neutral)

  if (accents.length === 0) {
    const names = [...new Set(primaries.map((c) => c.name))]
    return { score: 0.8, note: `all neutrals (${names.slice(0, 3).join(', ')})` }
  }
  if (accents.length === 1) {
    return { score: 0.95, note: `${accents[0].name} as the one accent against neutrals` }
  }

  const pairScores: number[] = []
  for (let i = 0; i < accents.length; i++) {
    for (let j = i + 1; j < accents.length; j++) {
      const a = hexToHsl(accents[i].hex)
      const b = hexToHsl(accents[j].hex)
      if (accents[i].name === accents[j].name) {
        pairScores.push(0.6) // matching colours top to bottom can look too uniform
        continue
      }
      const d = hueDistance(a.h, b.h)
      if (d <= 30) pairScores.push(0.85) // analogous
      else if (d >= 150) pairScores.push(0.7) // complementary
      else if (d <= 60) pairScores.push(0.45)
      else pairScores.push(0.25) // likely clash
    }
  }
  const extraAccentPenalty = Math.max(0, accents.length - 2) * 0.15
  const score = clamp01(mean(pairScores) - extraAccentPenalty)
  const names = accents.map((c) => c.name).join(' + ')
  const note = score >= 0.7 ? `${names} work together` : `${names} is a bold mix`
  return { score, note }
}

// ---------- Style ----------

function cosine(a: number[], b: number[]): number {
  let sum = 0
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i]
  return sum // embeddings are stored normalised
}

function jaccard(a: string[], b: string[]): number {
  if (a.length === 0 && b.length === 0) return 0.5
  const setA = new Set(a)
  const shared = b.filter((tag) => setA.has(tag)).length
  return shared / new Set([...a, ...b]).size
}

function makeStyleScorer() {
  const cache = new Map<string, number>()
  return (a: Item, b: Item): number => {
    const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`
    const cached = cache.get(key)
    if (cached !== undefined) return cached

    const tags = jaccard(a.style_tags, b.style_tags)
    let score = tags
    if (a.embedding && b.embedding) {
      // CLIP image-to-image cosine for clothes usually sits between ~0.55 and ~0.9
      const visual = clamp01((cosine(a.embedding, b.embedding) - 0.55) / 0.35)
      score = 0.6 * visual + 0.4 * tags
    }
    cache.set(key, score)
    return score
  }
}

// ---------- Feedback ----------

function pairKey(a: string, b: string) {
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

function buildFeedback(rows: FeedbackRow[]) {
  const pairs = new Map<string, number>()
  const rejected = new Set<string>()
  for (const row of rows) {
    if (row.rating < 0) rejected.add([...row.item_ids].sort().join('|'))
    for (let i = 0; i < row.item_ids.length; i++) {
      for (let j = i + 1; j < row.item_ids.length; j++) {
        const key = pairKey(row.item_ids[i], row.item_ids[j])
        pairs.set(key, (pairs.get(key) ?? 0) + row.rating)
      }
    }
  }
  return { pairs, rejected }
}

// ---------- Generation ----------

function combinations(groups: Item[][]): Item[][] {
  return groups.reduce<Item[][]>((acc, group) => acc.flatMap((combo) => group.map((item) => [...combo, item])), [[]])
}

export function generateOutfits(items: Item[], feedback: FeedbackRow[], options: GenerateOptions): Outfit[] {
  const now = options.now ?? new Date()
  const count = options.count ?? 5
  const target = OCCASIONS[options.occasion].formality
  const temperature = options.temperature ?? null
  const targetWarmth = temperature == null ? null : warmthTarget(temperature)
  const outerRule = outerwearRule(temperature)

  const byCategory = (category: Item['category']) => {
    let pool = items.filter((item) => item.category === category)
    // Too warm for heavy pieces (shoes and outerwear handled separately)
    if (temperature != null && temperature >= 22 && category !== 'shoes') pool = pool.filter((i) => i.warmth <= 3)
    // Too cold for shorts and other very light bottoms
    if (temperature != null && temperature < 14 && category === 'bottom') pool = pool.filter((i) => i.warmth >= 2)

    let eligible = pool.filter((item) => Math.abs(item.formality - target) <= 1)
    if (eligible.length === 0) eligible = pool.filter((item) => Math.abs(item.formality - target) <= 2)

    return eligible
      .map((item) => ({ item, fit: 0.6 * formalityFit(item, target) + 0.4 * freshness(item, now) }))
      .sort((a, b) => b.fit - a.fit)
      .slice(0, PER_CATEGORY_CANDIDATES)
      .map((entry) => entry.item)
  }

  const tops = byCategory('top')
  const bottoms = byCategory('bottom')
  const dresses = byCategory('dress')
  const shoes = byCategory('shoes')
  const outerwear = outerRule === 'none' ? [] : byCategory('outerwear')

  const shoeOptions: (Item | null)[][] = [shoes.length ? shoes : [null]]
  const outerOptions: (Item | null)[] =
    outerRule === 'required' && outerwear.length ? outerwear : [null, ...outerwear]

  const bases: Item[][] = [...combinations([tops, bottoms]), ...dresses.map((d) => [d])]
  const style = makeStyleScorer()
  const { pairs, rejected } = buildFeedback(feedback)

  const scored: Outfit[] = []
  for (const base of bases) {
    if (base.length === 0) continue
    for (const shoe of shoeOptions[0]) {
      for (const outer of outerOptions) {
        const outfit = [...base, shoe, outer].filter((i): i is Item => i !== null)

        // Rules
        const patterned = outfit.filter((item) => item.pattern !== 'solid').length
        if (patterned > 1) continue
        const formalities = outfit.map((item) => item.formality)
        if (Math.max(...formalities) - Math.min(...formalities) > 2) continue
        if (rejected.has(outfit.map((i) => i.id).sort().join('|'))) continue

        scored.push(scoreOutfit(outfit, { target, targetWarmth, temperature, now, style, pairs }))
      }
    }
  }

  return pickDiverse(scored.sort((a, b) => b.score - a.score), count)
}

type ScoreContext = {
  target: number
  targetWarmth: number | null
  temperature: number | null
  now: Date
  style: (a: Item, b: Item) => number
  pairs: Map<string, number>
}

function scoreOutfit(outfit: Item[], ctx: ScoreContext): Outfit {
  const color = colorHarmony(outfit)

  const stylePairs: number[] = []
  const feedbackPairs: number[] = []
  for (let i = 0; i < outfit.length; i++) {
    for (let j = i + 1; j < outfit.length; j++) {
      stylePairs.push(ctx.style(outfit[i], outfit[j]))
      const fb = ctx.pairs.get(pairKey(outfit[i].id, outfit[j].id))
      if (fb !== undefined) feedbackPairs.push(Math.tanh(fb / 2))
    }
  }

  const top = outfit.find((i) => i.category === 'top' || i.category === 'dress')
  const bottom = outfit.find((i) => i.category === 'bottom')
  const outer = outfit.find((i) => i.category === 'outerwear')
  let warmth = 1
  if (ctx.targetWarmth != null && top) {
    // Upper body counts most, an outer layer adds on top of what is underneath
    const upper = outer ? Math.min(5, outer.warmth * 0.7 + top.warmth * 0.4) : top.warmth
    const outfitWarmth = bottom ? upper * 0.75 + bottom.warmth * 0.25 : upper
    warmth = clamp01(1 - Math.abs(outfitWarmth - ctx.targetWarmth) / 4)
  }

  const breakdown: ScoreBreakdown = {
    color: color.score,
    style: mean(stylePairs),
    formality: mean(outfit.map((item) => formalityFit(item, ctx.target))),
    warmth,
    freshness: mean(outfit.map((item) => freshness(item, ctx.now))),
    feedback: mean(feedbackPairs),
  }

  const score =
    WEIGHTS.color * breakdown.color +
    WEIGHTS.style * breakdown.style +
    WEIGHTS.formality * breakdown.formality +
    WEIGHTS.warmth * breakdown.warmth +
    WEIGHTS.freshness * breakdown.freshness +
    WEIGHTS.feedback * breakdown.feedback

  return {
    itemIds: outfit.map((item) => item.id),
    score: Math.round(score * 100) / 100,
    breakdown,
    reason: explain(color.note, breakdown, ctx.temperature, Boolean(outer)),
  }
}

/** A plain-English line built from the scores. No LLM needed. */
function explain(colorNote: string, b: ScoreBreakdown, temperature: number | null, hasOuter: boolean): string {
  const parts = [colorNote.charAt(0).toUpperCase() + colorNote.slice(1)]
  if (b.style >= 0.6) parts.push('pieces share the same style')
  if (b.formality >= 0.9) parts.push('right dress level for the occasion')
  if (temperature != null && b.warmth >= 0.75) parts.push(hasOuter ? `layered for ${temperature}°C` : `light enough for ${temperature}°C`)
  if (b.freshness === 1) parts.push('nothing worn this week')
  if (b.feedback > 0.3) parts.push('includes pairings you liked before')
  return parts.join(', ') + '.'
}

function pickDiverse(sorted: Outfit[], count: number): Outfit[] {
  const chosen: Outfit[] = []
  for (const outfit of sorted) {
    const tooSimilar = chosen.some((picked) => {
      const shared = outfit.itemIds.filter((id) => picked.itemIds.includes(id)).length
      return outfit.itemIds.length - shared < 2
    })
    if (!tooSimilar) chosen.push(outfit)
    if (chosen.length === count) return chosen.sort((a, b) => b.score - a.score)
  }
  // Small wardrobe: fill up with the best remaining ones
  for (const outfit of sorted) {
    if (chosen.length === count) break
    if (!chosen.includes(outfit)) chosen.push(outfit)
  }
  return chosen.sort((a, b) => b.score - a.score)
}
