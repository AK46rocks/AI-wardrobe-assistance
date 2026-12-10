/** Pure colour helpers, shared by the server (photo analysis, scoring) and the UI. */

export type RGB = [number, number, number]
export type Lab = [number, number, number]

export type NamedColor = { name: string; hex: string; neutral: boolean }

/** Palette that photo colours snap to. Neutrals are colours that go with almost anything. */
export const PALETTE: NamedColor[] = [
  { name: 'black', hex: '#141414', neutral: true },
  { name: 'charcoal', hex: '#3a3f44', neutral: true },
  { name: 'grey', hex: '#8c8c8c', neutral: true },
  { name: 'light grey', hex: '#c8c8c8', neutral: true },
  { name: 'white', hex: '#f4f4f2', neutral: true },
  { name: 'cream', hex: '#efe6d0', neutral: true },
  { name: 'beige', hex: '#d4c3a3', neutral: true },
  { name: 'khaki', hex: '#b3a576', neutral: true },
  { name: 'tan', hex: '#bf9566', neutral: true },
  { name: 'brown', hex: '#6b4426', neutral: true },
  { name: 'navy', hex: '#1f2a44', neutral: true },
  { name: 'denim blue', hex: '#4b6a8d', neutral: true },
  { name: 'olive', hex: '#5f6136', neutral: true },
  { name: 'red', hex: '#c0392b', neutral: false },
  { name: 'burgundy', hex: '#7a1f2f', neutral: false },
  { name: 'pink', hex: '#e7a1b5', neutral: false },
  { name: 'orange', hex: '#e07b28', neutral: false },
  { name: 'mustard', hex: '#cf9f1c', neutral: false },
  { name: 'yellow', hex: '#f0d64b', neutral: false },
  { name: 'green', hex: '#2f8a55', neutral: false },
  { name: 'forest green', hex: '#24452f', neutral: false },
  { name: 'mint', hex: '#a7dac0', neutral: false },
  { name: 'teal', hex: '#1c7d78', neutral: false },
  { name: 'light blue', hex: '#a2c8e5', neutral: false },
  { name: 'blue', hex: '#2f5fb3', neutral: false },
  { name: 'purple', hex: '#6b3f9e', neutral: false },
  { name: 'lavender', hex: '#b8a5d8', neutral: false },
]

export function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '')
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean
  const num = Number.parseInt(full, 16)
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255]
}

export function rgbToHex([r, g, b]: RGB): string {
  return '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
}

/** Hue in degrees 0-360, saturation and lightness 0-1. */
export function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return { h: 0, s: 0, l }
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h: number
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  return { h: h * 60, s, l }
}

export function rgbToLab([r, g, b]: RGB): Lab {
  const lin = (v: number) => {
    const c = v / 255
    return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92
  }
  const [R, G, B] = [lin(r), lin(g), lin(b)]
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]
}

export function labDistance(a: Lab, b: Lab): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

const PALETTE_LAB = PALETTE.map((color) => ({ color, lab: rgbToLab(hexToRgb(color.hex)) }))

/** Snaps any colour to the closest palette colour (keeps the real hex for display). */
export function nameColor(rgb: RGB): NamedColor {
  const lab = rgbToLab(rgb)
  let best = PALETTE_LAB[0]
  let bestDistance = Infinity
  for (const entry of PALETTE_LAB) {
    const distance = labDistance(lab, entry.lab)
    if (distance < bestDistance) {
      bestDistance = distance
      best = entry
    }
  }
  // Dark navy sits between "black" and "charcoal" in Lab, so the nearest palette colour is often wrong.
  // Real black and charcoal are almost colourless (b* around -4 or higher), navy is clearly blue.
  if (best.color.name !== 'navy' && lab[0] < 40 && lab[2] <= -8 && lab[1] > -8) {
    const navy = PALETTE_LAB.find((entry) => entry.color.name === 'navy')!
    return { name: navy.color.name, neutral: navy.color.neutral, hex: rgbToHex(rgb) }
  }
  return { name: best.color.name, neutral: best.color.neutral, hex: rgbToHex(rgb) }
}

/** Shortest distance between two hues on the colour wheel, 0-180. */
export function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}
