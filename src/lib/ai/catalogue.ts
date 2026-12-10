import type { Category } from '../types'

/**
 * Garment types CLIP chooses between. Each one carries sensible defaults for formality and warmth,
 * because those come out more reliably from a lookup than from zero-shot guessing.
 * Add your own pieces here if CLIP keeps getting something wrong.
 */
export type GarmentType = {
  label: string // what CLIP is asked about: "a photo of a {label}"
  aka?: string[] // extra names CLIP also hears, averaged with the label (helps when CLIP mixes two garments up)
  category: Category
  formality: number // 1 lounge/gym, 2 casual, 3 smart casual, 4 business, 5 formal
  warmth: number // 1 very light, 5 heavy winter
}

export const GARMENT_TYPES: GarmentType[] = [
  // Tops
  { label: 't-shirt', category: 'top', formality: 2, warmth: 1 },
  { label: 'graphic t-shirt', category: 'top', formality: 1, warmth: 1 },
  { label: 'tank top', category: 'top', formality: 1, warmth: 1 },
  { label: 'polo shirt', category: 'top', formality: 3, warmth: 1 },
  { label: 'button-up shirt', category: 'top', formality: 3, warmth: 2 },
  { label: 'formal dress shirt', category: 'top', formality: 4, warmth: 2 },
  { label: 'blouse', category: 'top', formality: 3, warmth: 1 },
  { label: 'long sleeve top', aka: ['long sleeve shirt with a neckline'], category: 'top', formality: 2, warmth: 2 },
  { label: 'sweater', category: 'top', formality: 3, warmth: 4 },
  { label: 'cardigan', category: 'top', formality: 3, warmth: 3 },
  { label: 'hoodie', category: 'top', formality: 1, warmth: 3 },
  { label: 'sweatshirt', category: 'top', formality: 2, warmth: 3 },
  // Bottoms
  { label: 'jeans', aka: ['denim trousers'], category: 'bottom', formality: 2, warmth: 3 },
  { label: 'chinos', category: 'bottom', formality: 3, warmth: 2 },
  { label: 'suit trousers', category: 'bottom', formality: 5, warmth: 2 },
  { label: 'cargo pants', category: 'bottom', formality: 1, warmth: 3 },
  { label: 'joggers', aka: ['sweatpants', 'fleece track pants with elastic cuffs', 'a pair of trousers'], category: 'bottom', formality: 2, warmth: 3 },
  { label: 'shorts', category: 'bottom', formality: 2, warmth: 1 },
  { label: 'skirt', category: 'bottom', formality: 3, warmth: 1 },
  { label: 'leggings', aka: ['tight stretch trousers'], category: 'bottom', formality: 1, warmth: 2 },
  // Dresses
  { label: 'casual dress', category: 'dress', formality: 2, warmth: 1 },
  { label: 'evening dress', category: 'dress', formality: 5, warmth: 1 },
  { label: 'jumpsuit', category: 'dress', formality: 3, warmth: 2 },
  // Outerwear
  { label: 'blazer', category: 'outerwear', formality: 4, warmth: 3 },
  { label: 'suit jacket', category: 'outerwear', formality: 5, warmth: 3 },
  { label: 'denim jacket', category: 'outerwear', formality: 2, warmth: 3 },
  { label: 'leather jacket', category: 'outerwear', formality: 3, warmth: 3 },
  { label: 'bomber jacket', category: 'outerwear', formality: 2, warmth: 3 },
  { label: 'puffer jacket', category: 'outerwear', formality: 1, warmth: 5 },
  { label: 'wool overcoat', category: 'outerwear', formality: 4, warmth: 5 },
  { label: 'trench coat', category: 'outerwear', formality: 4, warmth: 4 },
  { label: 'rain jacket', category: 'outerwear', formality: 1, warmth: 3 },
  // Shoes
  { label: 'sneakers', category: 'shoes', formality: 2, warmth: 2 },
  { label: 'running shoes', category: 'shoes', formality: 1, warmth: 2 },
  { label: 'loafers', category: 'shoes', formality: 4, warmth: 2 },
  { label: 'formal leather shoes', category: 'shoes', formality: 5, warmth: 2 },
  { label: 'boots', category: 'shoes', formality: 3, warmth: 4 },
  { label: 'sandals', category: 'shoes', formality: 1, warmth: 1 },
  { label: 'heels', category: 'shoes', formality: 4, warmth: 1 },
  // Accessories
  { label: 'bag', category: 'accessory', formality: 3, warmth: 1 },
  { label: 'belt', category: 'accessory', formality: 3, warmth: 1 },
  { label: 'cap', category: 'accessory', formality: 1, warmth: 1 },
  { label: 'beanie', category: 'accessory', formality: 1, warmth: 4 },
  { label: 'scarf', category: 'accessory', formality: 3, warmth: 4 },
  { label: 'watch', category: 'accessory', formality: 3, warmth: 1 },
]

export const PATTERN_PROMPTS = {
  solid: 'a plain solid coloured piece of clothing',
  striped: 'a striped piece of clothing',
  checked: 'a checked plaid piece of clothing',
  floral: 'a floral print piece of clothing',
  graphic: 'a piece of clothing with a graphic print or big logo',
} as const

export const STYLE_PROMPTS = {
  minimal: 'a minimal, clean piece of clothing',
  classic: 'a classic, timeless piece of clothing',
  smart: 'a smart, tailored piece of clothing',
  streetwear: 'a streetwear piece of clothing',
  sporty: 'a sporty, athletic piece of clothing',
  preppy: 'a preppy piece of clothing',
  relaxed: 'a relaxed, comfy piece of clothing',
  bold: 'a bold, statement piece of clothing',
} as const

export function seasonsForWarmth(warmth: number): string[] {
  if (warmth <= 1) return ['spring', 'summer']
  if (warmth === 2) return ['spring', 'summer', 'autumn']
  if (warmth === 3) return ['spring', 'autumn', 'winter']
  return ['autumn', 'winter']
}
