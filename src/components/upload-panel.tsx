'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ImagePlus, Loader2 } from 'lucide-react'
import { isHeic, resizeForUpload } from '@/lib/client/resize'

type UploadState = { name: string; status: 'waiting' | 'uploading' | 'done' | 'check' | 'error'; message?: string }

export function UploadPanel() {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const [queue, setQueue] = useState<UploadState[]>([])
  const [dragging, setDragging] = useState(false)
  const busy = queue.some((entry) => entry.status === 'uploading' || entry.status === 'waiting')

  async function handleFiles(fileList: FileList | null) {
    const files = Array.from(fileList ?? []).filter((file) => file.type.startsWith('image/') || isHeic(file))
    if (files.length === 0) return

    setQueue(files.map((file) => ({ name: file.name, status: 'waiting' })))

    // One at a time: the first upload also loads the CLIP model, and this keeps the server calm
    for (const [index, file] of files.entries()) {
      const update = (patch: Partial<UploadState>) =>
        setQueue((q) => q.map((entry, i) => (i === index ? { ...entry, ...patch } : entry)))

      update({ status: 'uploading' })
      try {
        const body = new FormData()
        body.append('photo', await resizeForUpload(file), file.name.replace(/\.\w+$/, '.jpg'))
        const response = await fetch('/api/items', { method: 'POST', body })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error ?? 'Upload failed')

        const label = `${result.item.colors?.[0]?.name ?? ''} ${result.item.subcategory ?? result.item.category}`.trim()
        update(
          result.confidence < 0.35
            ? { status: 'check', message: `Tagged as ${label}, worth a quick check` }
            : { status: 'done', message: `Tagged as ${label}${result.source === 'gemini' ? ' (Gemini)' : ''}` },
        )
        router.refresh()
      } catch (error) {
        update({ status: 'error', message: error instanceof Error ? error.message : 'Upload failed' })
      }
    }
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          handleFiles(e.dataTransfer.files)
        }}
        className={`flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors disabled:opacity-60 ${
          dragging ? 'border-stone-900 bg-stone-100' : 'border-stone-300 hover:border-stone-500 hover:bg-white'
        }`}
      >
        {busy ? <Loader2 className="h-7 w-7 animate-spin text-stone-500" /> : <ImagePlus className="h-7 w-7 text-stone-500" />}
        <span className="font-medium">{busy ? 'Tagging your photos...' : 'Add clothes'}</span>
        <span className="text-sm text-stone-500">
          Drop photos here or tap to choose. One item per photo, plain background works best.
        </span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        className="hidden"
        onChange={(e) => {
          handleFiles(e.target.files)
          e.target.value = ''
        }}
      />

      {queue.length > 0 && (
        <ul className="divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white text-sm">
          {queue.map((entry, i) => (
            <li key={i} className="flex items-center justify-between gap-4 px-4 py-2">
              <span className="truncate text-stone-600">{entry.name}</span>
              <span
                className={
                  entry.status === 'error'
                    ? 'text-red-600'
                    : entry.status === 'check'
                      ? 'text-amber-600'
                      : entry.status === 'done'
                        ? 'text-emerald-700'
                        : 'text-stone-400'
                }
              >
                {entry.status === 'waiting' && 'Waiting'}
                {entry.status === 'uploading' && 'Tagging...'}
                {entry.message}
              </span>
            </li>
          ))}
        </ul>
      )}
      {busy && queue[0]?.status === 'uploading' && (
        <p className="text-xs text-stone-500">
          The very first photo takes longer while the tagging and photo-cleanup models download (about 200 MB, one time only).
        </p>
      )}
    </div>
  )
}
