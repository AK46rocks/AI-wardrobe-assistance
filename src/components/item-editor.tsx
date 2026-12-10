'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Trash2 } from 'lucide-react'
import { seasonsForWarmth } from '@/lib/ai/catalogue'
import { PALETTE } from '@/lib/color'
import { CATEGORIES, PATTERNS, type ItemColor, type ItemWithUrl } from '@/lib/types'

type ClientItem = Omit<ItemWithUrl, 'embedding'>

const FORMALITY = ['Lounge', 'Casual', 'Smart casual', 'Business', 'Formal']
const WARMTH = ['Very light', 'Light', 'Mid layer', 'Warm', 'Heavy']

export function ItemEditor({ item }: { item: ClientItem }) {
  const router = useRouter()
  const [form, setForm] = useState({
    category: item.category,
    subcategory: item.subcategory ?? '',
    pattern: item.pattern,
    formality: item.formality,
    warmth: item.warmth,
    colors: item.colors,
    styleTags: item.style_tags.join(', '),
  })
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((f) => ({ ...f, [key]: value }))
    setMessage(null)
  }

  function toggleColor(color: ItemColor) {
    const exists = form.colors.some((c) => c.name === color.name)
    if (exists) set('colors', form.colors.filter((c) => c.name !== color.name))
    else if (form.colors.length < 3) set('colors', [...form.colors, color])
  }

  async function save() {
    setSaving(true)
    const response = await fetch(`/api/items/${item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: form.category,
        subcategory: form.subcategory.trim() || null,
        pattern: form.pattern,
        formality: form.formality,
        warmth: form.warmth,
        seasons: seasonsForWarmth(form.warmth),
        colors: form.colors,
        style_tags: form.styleTags
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean),
        description: `${form.colors[0]?.name ?? ''} ${form.subcategory}`.trim() || null,
      }),
    })
    setSaving(false)
    setMessage(response.ok ? 'Saved' : 'Could not save, try again')
    if (response.ok) router.refresh()
  }

  async function remove() {
    if (!confirm('Delete this item from your wardrobe?')) return
    await fetch(`/api/items/${item.id}`, { method: 'DELETE' })
    router.push('/wardrobe')
    router.refresh()
  }

  return (
    <div className="grid gap-8 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
        {item.image_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.image_url} alt={item.description ?? ''} className="w-full object-contain" />
        )}
      </div>

      <div className="space-y-6">
        <Field label="Category">
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => (
              <Chip key={c} active={form.category === c} onClick={() => set('category', c)}>
                {c}
              </Chip>
            ))}
          </div>
        </Field>

        <Field label="Type">
          <input
            value={form.subcategory}
            onChange={(e) => set('subcategory', e.target.value)}
            placeholder="e.g. oxford shirt"
            className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
          />
        </Field>

        <Field label={`Colours (main first, up to 3)`}>
          <div className="flex flex-wrap gap-2">
            {PALETTE.map((p) => {
              const index = form.colors.findIndex((c) => c.name === p.name)
              return (
                <button
                  key={p.name}
                  type="button"
                  title={p.name}
                  onClick={() => toggleColor(index >= 0 ? form.colors[index] : p)}
                  className={`relative h-8 w-8 rounded-full border-2 ${index >= 0 ? 'border-stone-900' : 'border-white ring-1 ring-stone-200'}`}
                  style={{ backgroundColor: p.hex }}
                >
                  {index >= 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-stone-900 text-[10px] text-white">
                      {index + 1}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
          <p className="mt-2 text-xs text-stone-500">
            Selected: {form.colors.map((c) => c.name).join(', ') || 'none'}
          </p>
        </Field>

        <Field label="Pattern">
          <div className="flex flex-wrap gap-2">
            {PATTERNS.map((p) => (
              <Chip key={p} active={form.pattern === p} onClick={() => set('pattern', p)}>
                {p}
              </Chip>
            ))}
          </div>
        </Field>

        <Field label={`Formality: ${FORMALITY[form.formality - 1]}`}>
          <Scale value={form.formality} onChange={(v) => set('formality', v)} />
        </Field>

        <Field label={`Warmth: ${WARMTH[form.warmth - 1]}`}>
          <Scale value={form.warmth} onChange={(v) => set('warmth', v)} />
        </Field>

        <Field label="Style tags (comma separated)">
          <input
            value={form.styleTags}
            onChange={(e) => set('styleTags', e.target.value)}
            placeholder="minimal, smart"
            className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
          />
        </Field>

        <div className="flex items-center gap-3">
          <button
            onClick={save}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-full bg-stone-900 px-5 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save changes
          </button>
          <button
            onClick={remove}
            className="inline-flex items-center gap-1 rounded-full px-4 py-2 text-sm text-red-600 hover:bg-red-50"
          >
            <Trash2 className="h-4 w-4" /> Delete
          </button>
          {message && <span className="text-sm text-stone-500">{message}</span>}
        </div>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-sm font-medium text-stone-700">{label}</p>
      {children}
    </div>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3 py-1 text-sm capitalize transition-colors ${
        active ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-300 hover:bg-white'
      }`}
    >
      {children}
    </button>
  )
}

function Scale({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex gap-2">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          className={`h-9 w-9 rounded-lg border text-sm ${
            n === value ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-300 hover:bg-white'
          }`}
        >
          {n}
        </button>
      ))}
    </div>
  )
}
