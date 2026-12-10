import { OutfitGenerator } from '@/components/outfit-generator'

export default function Home() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">What should I wear?</h1>
        <p className="mt-1 text-sm text-stone-500">
          Pick the occasion and the weather. Rate suggestions to teach it your taste.
        </p>
      </div>
      <OutfitGenerator />
    </div>
  )
}
