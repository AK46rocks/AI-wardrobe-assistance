'use client'

import { useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { Check, CloudSun, Loader2, Shirt, Sparkles, ThumbsDown, ThumbsUp } from 'lucide-react'
import { MannequinOutfit, type ModelType } from '@/components/mannequin-outfit'
import { OCCASIONS, type ItemWithUrl, type Occasion, type Outfit } from '@/lib/types'

type ClientItem = Omit<ItemWithUrl, 'embedding'>

const ORDER = ['outerwear', 'top', 'dress', 'bottom', 'shoes', 'accessory']

// Which mannequin to show, remembered in this browser
const MODEL_KEY = 'wardrobe-model'
const modelListeners = new Set<() => void>()
function subscribeModel(listener: () => void) {
  modelListeners.add(listener)
  return () => void modelListeners.delete(listener)
}
function readModel(): ModelType {
  return localStorage.getItem(MODEL_KEY) === 'male' ? 'male' : 'female'
}
function saveModel(model: ModelType) {
  localStorage.setItem(MODEL_KEY, model)
  modelListeners.forEach((listener) => listener())
}

export function OutfitGenerator() {
  const [occasion, setOccasion] = useState<Occasion>('casual')
  const [temperature, setTemperature] = useState<string>('')
  const [weatherNote, setWeatherNote] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [outfits, setOutfits] = useState<Outfit[] | null>(null)
  const [items, setItems] = useState<Record<string, ClientItem>>({})
  const [rated, setRated] = useState<Record<string, 'up' | 'worn'>>({})
  const model = useSyncExternalStore(subscribeModel, readModel, () => 'female' as ModelType)

  async function useMyWeather() {
    setWeatherNote('Finding your location...')
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          // Open-Meteo is free and needs no API key
          const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.latitude}&longitude=${coords.longitude}&current=apparent_temperature`
          const data = await (await fetch(url)).json()
          const feelsLike = Math.round(data.current.apparent_temperature)
          setTemperature(String(feelsLike))
          setWeatherNote(`Feels like ${feelsLike}°C where you are`)
        } catch {
          setWeatherNote('Could not load the weather, type the temperature instead')
        }
      },
      () => setWeatherNote('Location blocked, type the temperature instead'),
    )
  }

  async function generate() {
    setLoading(true)
    setError(null)
    setRated({})
    try {
      const response = await fetch('/api/outfits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ occasion, temperature: temperature === '' ? null : Number(temperature) }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Something went wrong')
      setOutfits(result.outfits)
      setItems(Object.fromEntries(result.items.map((item: ClientItem) => [item.id, item])))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  const key = (outfit: Outfit) => outfit.itemIds.join('|')

  async function rate(outfit: Outfit, rating: 1 | -1) {
    await fetch('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemIds: outfit.itemIds, rating, occasion }),
    })
    if (rating === -1) setOutfits((list) => list?.filter((o) => key(o) !== key(outfit)) ?? null)
    else setRated((r) => ({ ...r, [key(outfit)]: 'up' }))
  }

  async function wear(outfit: Outfit) {
    await fetch('/api/wear', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemIds: outfit.itemIds }),
    })
    setRated((r) => ({ ...r, [key(outfit)]: 'worn' }))
  }

  return (
    <div className="space-y-8">
      <div className="space-y-5 rounded-2xl border border-stone-200 bg-white p-5">
        <div>
          <p className="mb-2 text-sm font-medium text-stone-700">Occasion</p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(OCCASIONS) as Occasion[]).map((o) => (
              <button
                key={o}
                onClick={() => setOccasion(o)}
                className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${
                  occasion === o ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-300 hover:bg-stone-100'
                }`}
              >
                {OCCASIONS[o].label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium text-stone-700">Temperature (optional)</p>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center rounded-lg border border-stone-300">
              <input
                type="number"
                inputMode="numeric"
                value={temperature}
                onChange={(e) => setTemperature(e.target.value)}
                placeholder="e.g. 8"
                className="w-24 rounded-l-lg px-3 py-2 text-sm outline-none"
              />
              <span className="px-3 text-sm text-stone-500">°C</span>
            </div>
            <button
              onClick={useMyWeather}
              className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-100"
            >
              <CloudSun className="h-4 w-4" /> Use my weather
            </button>
            {weatherNote && <span className="text-xs text-stone-500">{weatherNote}</span>}
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium text-stone-700">Show outfits on</p>
          <div className="flex gap-2">
            {(['female', 'male'] as const).map((m) => (
              <button
                key={m}
                onClick={() => saveModel(m)}
                className={`rounded-full border px-3 py-1.5 text-sm capitalize transition-colors ${
                  model === m ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-300 hover:bg-stone-100'
                }`}
              >
                {m} model
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={generate}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-full bg-stone-900 px-5 py-2.5 text-sm font-medium text-white disabled:opacity-60"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          Suggest outfits
        </button>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>

      {outfits && outfits.length === 0 && (
        <p className="text-sm text-stone-500">
          No outfits fit yet. You need at least one top and one bottom (or a dress) near this occasion&apos;s dress
          level. <Link href="/wardrobe" className="underline">Add more clothes</Link>.
        </p>
      )}

      {outfits && outfits.length > 0 && (
        <ul className="grid gap-5 md:grid-cols-2">
          {outfits.map((outfit) => {
            const pieces = outfit.itemIds
              .map((id) => items[id])
              .filter(Boolean)
              .sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category))
            const state = rated[key(outfit)]
            return (
              <li key={key(outfit)} className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
                <div className="grid grid-cols-[minmax(0,5fr)_minmax(0,6fr)] gap-1 bg-stone-100 p-1">
                  <div className="aspect-[300/660] overflow-hidden rounded-lg bg-stone-50">
                    <MannequinOutfit pieces={pieces} model={model} />
                  </div>
                  <div className="grid auto-rows-min grid-cols-2 content-start gap-1">
                    {pieces.map((piece) => (
                      <Link key={piece.id} href={`/wardrobe/${piece.id}`} className="aspect-[3/4] overflow-hidden rounded-lg bg-white">
                        {piece.image_url && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={piece.image_url} alt={piece.description ?? piece.category} className="h-full w-full object-cover" />
                        )}
                      </Link>
                    ))}
                  </div>
                </div>
                <div className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm capitalize text-stone-700">
                      {pieces.map((p) => p.description ?? p.subcategory ?? p.category).join(' · ')}
                    </p>
                    <span className="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-600">
                      {Math.round(outfit.score * 100)}
                    </span>
                  </div>
                  {outfit.reason && <p className="text-sm text-stone-500">{outfit.reason}</p>}
                  <div className="flex items-center gap-2">
                    <IconButton label="Like" active={state === 'up'} onClick={() => rate(outfit, 1)}>
                      <ThumbsUp className="h-4 w-4" />
                    </IconButton>
                    <IconButton label="Not for me" onClick={() => rate(outfit, -1)}>
                      <ThumbsDown className="h-4 w-4" />
                    </IconButton>
                    <button
                      onClick={() => wear(outfit)}
                      disabled={state === 'worn'}
                      className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-stone-300 px-3 py-1.5 text-sm hover:bg-stone-100 disabled:border-emerald-600 disabled:text-emerald-700"
                    >
                      {state === 'worn' ? <Check className="h-4 w-4" /> : <Shirt className="h-4 w-4" />}
                      {state === 'worn' ? 'Logged' : 'Wearing this'}
                    </button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function IconButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string
  active?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`rounded-full border p-2 transition-colors ${
        active ? 'border-emerald-600 bg-emerald-50 text-emerald-700' : 'border-stone-300 hover:bg-stone-100'
      }`}
    >
      {children}
    </button>
  )
}
