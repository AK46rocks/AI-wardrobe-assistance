import type { ItemColor } from '@/lib/types'

export function ColorDots({ colors }: { colors: ItemColor[] }) {
  return (
    <span className="flex -space-x-1">
      {colors.map((color) => (
        <span
          key={color.name}
          title={color.name}
          className="h-4 w-4 rounded-full border border-white ring-1 ring-stone-200"
          style={{ backgroundColor: color.hex }}
        />
      ))}
    </span>
  )
}
