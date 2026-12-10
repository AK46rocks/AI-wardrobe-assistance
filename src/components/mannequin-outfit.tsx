import type { Category } from '@/lib/types'

export type ModelType = 'female' | 'male'

type Piece = { id: string; category: Category; subcategory: string | null; image_url: string | null }

/** A square box (in viewBox units) the garment photo is fitted into. */
type Box = { x: number; y: number; size: number }

const VIEW_WIDTH = 300
const VIEW_HEIGHT = 660
const BODY = '#e3dfd9'
const FILTER_ID = 'white-to-alpha'

// Photos are square with the garment centred on white, so a box places the garment by its centre.
// The WHITE_TO_ALPHA filter makes that white background transparent, so garments stay opaque and layer properly.
const centred = (cx: number, cy: number, size: number): Box => ({ x: cx - size / 2, y: cy - size / 2, size })

function boxFor(piece: Piece): { box: Box; layer: number } | null {
  const name = (piece.subcategory ?? '').toLowerCase()
  switch (piece.category) {
    case 'dress':
      return { box: centred(150, 290, 420), layer: 3 }
    case 'bottom':
      return /short|skirt/.test(name)
        ? { box: centred(150, 395, 250), layer: 2 }
        : { box: centred(150, 440, 335), layer: 2 }
    case 'top':
      return { box: centred(150, 215, 250), layer: 4 }
    case 'outerwear':
      return { box: centred(150, 225, 300), layer: 3 } // behind the top so it reads as an open layer
    case 'shoes':
      return { box: centred(150, 590, 170), layer: 2 }
    case 'accessory':
      if (/cap|hat|beanie|beret/.test(name)) return { box: centred(150, 45, 120), layer: 6 }
      if (/scarf/.test(name)) return { box: centred(150, 125, 130), layer: 6 }
      if (/belt/.test(name)) return { box: centred(150, 305, 180), layer: 6 }
      if (/watch|bracelet/.test(name)) return { box: centred(262, 335, 60), layer: 6 }
      if (/bag|backpack|tote|purse/.test(name)) return { box: centred(255, 400, 130), layer: 6 }
      return { box: centred(255, 480, 90), layer: 6 }
  }
}

const SHAPES: Record<ModelType, { torso: string; arm: string }> = {
  male: {
    torso:
      'M78 125 Q78 112 100 108 L138 100 L162 100 L200 108 Q222 112 222 125 L212 215 Q206 270 200 300 L202 352 L98 352 L100 300 Q94 270 88 215 Z',
    arm: 'M78 122 Q56 128 52 162 L42 300 Q40 332 52 340 Q66 344 70 330 L90 200 Z',
  },
  female: {
    torso:
      'M92 125 Q92 112 112 108 L138 100 L162 100 L188 108 Q208 112 208 125 L204 205 Q192 255 190 295 Q212 320 212 352 L88 352 Q88 320 110 295 Q108 255 96 205 Z',
    arm: 'M92 122 Q74 128 70 160 L58 290 Q56 322 66 330 Q78 332 80 318 L98 200 Z',
  },
}

const LEG = 'M98 345 L151 345 L147 470 Q143 520 139 572 L139 598 Q130 612 111 606 L112 572 Q108 520 104 470 Z'

function Mannequin({ model }: { model: ModelType }) {
  const mirrored = `translate(${VIEW_WIDTH} 0) scale(-1 1)`
  const shape = SHAPES[model]
  return (
    <g fill={BODY}>
      <ellipse cx="150" cy="58" rx="25" ry="31" />
      <rect x="138" y="82" width="24" height="30" rx="6" />
      <path d={LEG} />
      <path d={LEG} transform={mirrored} />
      <path d={shape.arm} />
      <path d={shape.arm} transform={mirrored} />
      <path d={shape.torso} />
    </g>
  )
}

/** Flat-lay photos placed on a simple male or female mannequin. Free, instant and colour-exact. */
export function MannequinOutfit({ pieces, model }: { pieces: Piece[]; model: ModelType }) {
  const placed = pieces
    .flatMap((piece) => {
      const slot = boxFor(piece)
      return piece.image_url && slot ? [{ piece, ...slot }] : []
    })
    .sort((a, b) => a.layer - b.layer)

  return (
    <svg
      viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      role="img"
      aria-label={`Outfit shown on a ${model} mannequin`}
      className="h-full w-full"
    >
      <defs>
        {/* alpha = 44.5 - 15 * (r + g + b): pure white becomes transparent, anything slightly darker is opaque */}
        <filter id={FILTER_ID} colorInterpolationFilters="sRGB" x="0" y="0" width="100%" height="100%">
          <feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  -15 -15 -15 0 44.5" />
        </filter>
      </defs>
      <Mannequin model={model} />
      {placed.map(({ piece, box }) => (
        <image
          key={piece.id}
          href={piece.image_url ?? undefined}
          x={box.x}
          y={box.y}
          width={box.size}
          height={box.size}
          preserveAspectRatio="xMidYMid meet"
          filter={`url(#${FILTER_ID})`}
        />
      ))}
    </svg>
  )
}
