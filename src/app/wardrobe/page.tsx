import { Suspense } from 'react'
import { listItems } from '@/lib/data'
import { WardrobeGrid } from '@/components/wardrobe-grid'
import { UploadPanel } from '@/components/upload-panel'

export default function WardrobePage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Your wardrobe</h1>
        <p className="mt-1 text-sm text-stone-500">
          Add a photo of each piece. Tags are filled in automatically, tap an item to fix anything that looks off.
        </p>
      </div>

      <UploadPanel />

      <Suspense fallback={<p className="text-sm text-stone-500">Loading your clothes...</p>}>
        <Items />
      </Suspense>
    </div>
  )
}

async function Items() {
  let items: Awaited<ReturnType<typeof listItems>>
  try {
    items = await listItems()
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : typeof error === 'object' && error && 'message' in error
          ? String((error as { message: unknown }).message)
          : 'Unknown error'
    console.error('Failed to load wardrobe:', error)
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        <p className="font-medium">Could not load your wardrobe</p>
        <p className="mt-1 break-words">{message}</p>
        <p className="mt-2 text-red-700">
          Check SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local (restart the dev server after editing), run
          supabase/schema.sql in the Supabase SQL editor, and make sure the private &quot;wardrobe&quot; storage
          bucket exists.
        </p>
      </div>
    )
  }

  // Embeddings are large and not needed in the browser
  return <WardrobeGrid items={items.map(({ embedding: _embedding, ...item }) => item)} />
}
