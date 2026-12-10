import 'server-only'
import { BUCKET, supabase } from './supabase'
import type { FeedbackRow, Item, ItemWithUrl } from './types'

const SIGNED_URL_TTL = 60 * 60 // 1 hour

/** pgvector comes back from PostgREST as a string like "[0.1,0.2,...]" */
function parseEmbedding(value: unknown): number[] | null {
  if (Array.isArray(value)) return value as number[]
  if (typeof value === 'string' && value.startsWith('[')) return JSON.parse(value) as number[]
  return null
}

function toItem(row: Record<string, unknown>): Item {
  return { ...(row as Item), embedding: parseEmbedding(row.embedding) }
}

async function withSignedUrls(items: Item[]): Promise<ItemWithUrl[]> {
  if (items.length === 0) return []
  const { data, error } = await supabase()
    .storage.from(BUCKET)
    .createSignedUrls(
      items.map((item) => item.image_path),
      SIGNED_URL_TTL,
    )
  if (error) throw error

  const urlByPath = new Map(data.map((entry) => [entry.path, entry.signedUrl]))
  return items.map((item) => ({ ...item, image_url: urlByPath.get(item.image_path) ?? null }))
}

export async function listItems(options: { withUrls?: boolean } = {}): Promise<ItemWithUrl[]> {
  const { data, error } = await supabase()
    .from('items')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw error

  const items = data.map(toItem)
  return options.withUrls === false
    ? items.map((item) => ({ ...item, image_url: null }))
    : withSignedUrls(items)
}

export async function getItem(id: string): Promise<ItemWithUrl | null> {
  const { data, error } = await supabase().from('items').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  if (!data) return null
  const [item] = await withSignedUrls([toItem(data)])
  return item
}

export async function getItemsByIds(ids: string[]): Promise<ItemWithUrl[]> {
  const { data, error } = await supabase().from('items').select('*').in('id', ids)
  if (error) throw error
  return withSignedUrls(data.map(toItem))
}

export async function uploadImage(path: string, image: Buffer) {
  const { error } = await supabase()
    .storage.from(BUCKET)
    .upload(path, image, { contentType: 'image/jpeg', upsert: false })
  if (error) throw error
}

export async function insertItem(
  item: Omit<Item, 'id' | 'created_at' | 'last_worn_at'>,
): Promise<Item> {
  const { data, error } = await supabase()
    .from('items')
    .insert({ ...item, embedding: item.embedding ? JSON.stringify(item.embedding) : null })
    .select('*')
    .single()
  if (error) throw error
  return toItem(data)
}

export type ItemPatch = Partial<
  Pick<
    Item,
    'category' | 'subcategory' | 'colors' | 'pattern' | 'formality' | 'warmth' | 'seasons' | 'style_tags' | 'description'
  >
>

export async function updateItem(id: string, patch: ItemPatch) {
  const { error } = await supabase().from('items').update(patch).eq('id', id)
  if (error) throw error
}

export async function deleteItem(id: string) {
  const { data, error } = await supabase().from('items').select('image_path').eq('id', id).maybeSingle()
  if (error) throw error
  if (!data) return

  await supabase().storage.from(BUCKET).remove([data.image_path])
  const { error: deleteError } = await supabase().from('items').delete().eq('id', id)
  if (deleteError) throw deleteError
}

export async function listFeedback(): Promise<FeedbackRow[]> {
  const { data, error } = await supabase().from('outfit_feedback').select('item_ids, rating')
  if (error) throw error
  return data as FeedbackRow[]
}

export async function addFeedback(itemIds: string[], rating: 1 | -1, occasion?: string) {
  const { error } = await supabase()
    .from('outfit_feedback')
    .insert({ item_ids: itemIds, rating, occasion: occasion ?? null })
  if (error) throw error
}

export async function logWear(itemIds: string[]) {
  const now = new Date().toISOString()
  const { error } = await supabase().from('wear_log').insert({ item_ids: itemIds, worn_at: now })
  if (error) throw error
  const { error: updateError } = await supabase()
    .from('items')
    .update({ last_worn_at: now })
    .in('id', itemIds)
  if (updateError) throw updateError
}
