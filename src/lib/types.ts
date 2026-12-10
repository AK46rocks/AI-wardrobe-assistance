export const CATEGORIES = ['top', 'bottom', 'dress', 'outerwear', 'shoes', 'accessory'] as const
export type Category = (typeof CATEGORIES)[number]

export const PATTERNS = ['solid', 'striped', 'checked', 'floral', 'graphic', 'other'] as const
export type Pattern = (typeof PATTERNS)[number]

export const OCCASIONS = {
  lounge: { label: 'Lounge / gym', formality: 1 },
  casual: { label: 'Casual', formality: 2 },
  'smart-casual': { label: 'Smart casual', formality: 3 },
  work: { label: 'Work / office', formality: 3 },
  date: { label: 'Date night', formality: 3 },
  formal: { label: 'Formal', formality: 5 },
} as const
export type Occasion = keyof typeof OCCASIONS

export type ItemColor = {
  name: string
  hex: string
  neutral: boolean
}

export type Item = {
  id: string
  image_path: string
  category: Category
  subcategory: string | null
  colors: ItemColor[]
  pattern: Pattern
  formality: number
  warmth: number
  seasons: string[]
  style_tags: string[]
  description: string | null
  embedding: number[] | null
  last_worn_at: string | null
  created_at: string
}

export type ItemWithUrl = Item & { image_url: string | null }

export type FeedbackRow = { item_ids: string[]; rating: number }

export type ScoreBreakdown = {
  color: number
  style: number
  formality: number
  warmth: number
  freshness: number
  feedback: number
}

export type Outfit = {
  itemIds: string[]
  score: number
  breakdown: ScoreBreakdown
  reason?: string
}
