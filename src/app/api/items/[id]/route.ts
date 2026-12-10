import { z } from 'zod'
import { deleteItem, updateItem } from '@/lib/data'
import { CATEGORIES, PATTERNS } from '@/lib/types'

const PatchSchema = z
  .object({
    category: z.enum(CATEGORIES),
    subcategory: z.string().trim().max(60).nullable(),
    colors: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(30),
          hex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
          neutral: z.boolean(),
        }),
      )
      .max(3),
    pattern: z.enum(PATTERNS),
    formality: z.number().int().min(1).max(5),
    warmth: z.number().int().min(1).max(5),
    seasons: z.array(z.enum(['spring', 'summer', 'autumn', 'winter'])),
    style_tags: z.array(z.string().trim().toLowerCase().min(1).max(20)).max(6),
    description: z.string().trim().max(200).nullable(),
  })
  .partial()

export async function PATCH(request: Request, ctx: RouteContext<'/api/items/[id]'>) {
  const { id } = await ctx.params
  const parsed = PatchSchema.safeParse(await request.json())
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message }, { status: 400 })

  await updateItem(id, parsed.data)
  return Response.json({ ok: true })
}

export async function DELETE(_request: Request, ctx: RouteContext<'/api/items/[id]'>) {
  const { id } = await ctx.params
  await deleteItem(id)
  return Response.json({ ok: true })
}
