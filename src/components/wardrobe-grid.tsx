'use client'

import { useState } from 'react'
import Link from 'next/link'
import { CATEGORIES, type Category, type ItemWithUrl } from '@/lib/types'
import { ColorDots } from './color-dots'

type ClientItem = Omit<ItemWithUrl, 'embedding'>

const LABELS: Record<Category | 'all', string> = {
  all: 'All',
  top: 'Tops',
  bottom: 'Bottoms',
  dress: 'Dresses',
  outerwear: 'Outerwear',
  shoes: 'Shoes',
  accessory: 'Accessories',
}

export function WardrobeGrid({ items }: { items: ClientItem[] }) {
  const [filter, setFilter] = useState<Category | 'all'>('all')
  const visible = filter === 'all' ? items : items.filter((item) => item.category === filter)

  if (items.length === 0) {
    return <p className="text-sm text-stone-500">No clothes yet. Add a few tops, bottoms and shoes to get outfits.</p>
  }

  const counts = Object.fromEntries(CATEGORIES.map((c) => [c, items.filter((i) => i.category === c).length]))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(['all', ...CATEGORIES] as const).map((key) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`rounded-full border px-3 py-1 text-sm transition-colors ${
              filter === key ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-300 hover:bg-white'
            }`}
          >
            {LABELS[key]} {key === 'all' ? items.length : counts[key]}
          </button>
        ))}
      </div>

      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
        {visible.map((item) => (
          <li key={item.id}>
            <Link
              href={`/wardrobe/${item.id}`}
              className="group block overflow-hidden rounded-xl border border-stone-200 bg-white transition-shadow hover:shadow-md"
            >
              <div className="aspect-square bg-stone-100">
                {item.image_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.image_url} alt={item.description ?? ''} className="h-full w-full object-cover" />
                )}
              </div>
              <div className="space-y-1 p-3">
                <p className="truncate text-sm font-medium capitalize">{item.subcategory ?? item.category}</p>
                <div className="flex items-center justify-between">
                  <ColorDots colors={item.colors} />
                  <span className="text-xs text-stone-400">formality {item.formality}</span>
                </div>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
