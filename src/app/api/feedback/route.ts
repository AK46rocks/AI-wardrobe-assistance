import { z } from 'zod'
import { addFeedback } from '@/lib/data'

const BodySchema = z.object({
  itemIds: z.array(z.uuid()).min(1).max(8),
  rating: z.union([z.literal(1), z.literal(-1)]),
  occasion: z.string().max(30).optional(),
})

export async function POST(request: Request) {
  const parsed = BodySchema.safeParse(await request.json())
  if (!parsed.success) return Response.json({ error: 'Invalid feedback' }, { status: 400 })

  await addFeedback(parsed.data.itemIds, parsed.data.rating, parsed.data.occasion)
  return Response.json({ ok: true })
}
