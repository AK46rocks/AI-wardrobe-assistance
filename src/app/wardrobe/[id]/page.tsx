import { Suspense } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { getItem } from '@/lib/data'
import { ItemEditor } from '@/components/item-editor'

export default function ItemPage({ params }: PageProps<'/wardrobe/[id]'>) {
  return (
    <div className="space-y-6">
      <Link href="/wardrobe" className="inline-flex items-center gap-1 text-sm text-stone-500 hover:text-stone-900">
        <ArrowLeft className="h-4 w-4" /> Back to wardrobe
      </Link>
      <Suspense fallback={<p className="text-sm text-stone-500">Loading item...</p>}>
        <Item params={params} />
      </Suspense>
    </div>
  )
}

async function Item({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const item = await getItem(id)
  if (!item) notFound()
  const { embedding: _embedding, ...clientItem } = item
  return <ItemEditor item={clientItem} />
}
