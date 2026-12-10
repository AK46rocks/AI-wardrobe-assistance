import { z } from 'zod'
import { listFeedback, listItems } from '@/lib/data'
import { generateOutfits } from '@/lib/outfits/engine'
import { OCCASIONS, type Occasion } from '@/lib/types'

const BodySchema = z.object({
  occasion: z.enum(Object.keys(OCCASIONS) as [Occasion, ...Occasion[]]),
  temperature: z.number().min(-40).max(55).nullable().optional(),
})

export async function POST(request: Request) {
  const parsed = BodySchema.safeParse(await request.json())
  if (!parsed.success) return Response.json({ error: 'Invalid occasion or temperature' }, { status: 400 })

  const [items, feedback] = await Promise.all([listItems(), listFeedback()])
  const outfits = generateOutfits(items, feedback, {
    occasion: parsed.data.occasion,
    temperature: parsed.data.temperature ?? null,
  })

  // Send only what the UI needs (no embeddings)
  const usedIds = new Set(outfits.flatMap((o) => o.itemIds))
  const usedItems = items
    .filter((item) => usedIds.has(item.id))
    .map(({ embedding: _embedding, ...item }) => item)

  return Response.json({ outfits, items: usedItems })
}
