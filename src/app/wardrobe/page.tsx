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
  const items = await listItems()
  // Embeddings are large and not needed in the browser
  return <WardrobeGrid items={items.map(({ embedding: _embedding, ...item }) => item)} />
}
