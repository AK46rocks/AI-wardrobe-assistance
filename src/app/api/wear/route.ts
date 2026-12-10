import { z } from 'zod'
import { logWear } from '@/lib/data'

const BodySchema = z.object({ itemIds: z.array(z.uuid()).min(1).max(8) })

export async function POST(request: Request) {
  const parsed = BodySchema.safeParse(await request.json())
  if (!parsed.success) return Response.json({ error: 'Invalid items' }, { status: 400 })

  await logWear(parsed.data.itemIds)
  return Response.json({ ok: true })
}
