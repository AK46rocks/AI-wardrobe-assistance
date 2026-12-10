import 'server-only'
import sharp from 'sharp'
import { labDistance, nameColor, rgbToLab, type Lab, type NamedColor, type RGB } from '../color'

/**
 * Finds the main colours of the garment straight from the pixels, no AI needed:
 * 1. shrink the photo to 96px,
 * 2. guess the background from the border pixels and drop pixels close to it,
 * 3. k-means cluster what is left (in Lab space, which matches how humans see colour),
 * 4. snap each cluster to a named palette colour.
 */
export async function extractColors(jpeg: Buffer, maxColors = 3): Promise<NamedColor[]> {
  const { data, info } = await sharp(jpeg)
    .resize(96, 96, { fit: 'inside' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })

  const { width, height } = info
  const pixels: RGB[] = []
  const border: Lab[] = []
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3
      const rgb: RGB = [data[i], data[i + 1], data[i + 2]]
      pixels.push(rgb)
      if (x < 3 || y < 3 || x >= width - 3 || y >= height - 3) border.push(rgbToLab(rgb))
    }
  }

  const background = medianLab(border)
  const labs = pixels.map(rgbToLab)
  let foreground = labs.filter((lab) => labDistance(lab, background) > 18)
  // Garment fills the frame or matches the background: fall back to the centre of the photo
  if (foreground.length < labs.length * 0.12) foreground = centre(labs, width, height)

  const clusters = kMeans(foreground, 4)
  const total = foreground.length
  const result: NamedColor[] = []
  for (const cluster of clusters.sort((a, b) => b.size - a.size)) {
    if (cluster.size / total < 0.1) continue
    const named = nameColor(labToRgb(cluster.centroid))
    if (!result.some((c) => c.name === named.name)) result.push(named)
    if (result.length === maxColors) break
  }
  return result.length > 0 ? result : [nameColor(labToRgb(clusters[0].centroid))]
}

function medianLab(values: Lab[]): Lab {
  const median = (arr: number[]) => arr.sort((a, b) => a - b)[Math.floor(arr.length / 2)]
  return [median(values.map((v) => v[0])), median(values.map((v) => v[1])), median(values.map((v) => v[2]))]
}

function centre(labs: Lab[], width: number, height: number): Lab[] {
  const out: Lab[] = []
  for (let y = Math.floor(height * 0.25); y < height * 0.75; y++) {
    for (let x = Math.floor(width * 0.25); x < width * 0.75; x++) out.push(labs[y * width + x])
  }
  return out
}

function kMeans(points: Lab[], k: number, iterations = 12): { centroid: Lab; size: number }[] {
  // Deterministic farthest-point initialisation so the same photo always gives the same colours
  const centroids: Lab[] = [points[Math.floor(points.length / 2)]]
  while (centroids.length < Math.min(k, points.length)) {
    let farthest = points[0]
    let farthestDistance = -1
    for (const p of points) {
      const d = Math.min(...centroids.map((c) => labDistance(p, c)))
      if (d > farthestDistance) {
        farthestDistance = d
        farthest = p
      }
    }
    centroids.push(farthest)
  }

  let assignment = new Array<number>(points.length).fill(0)
  for (let iter = 0; iter < iterations; iter++) {
    assignment = points.map((p) => {
      let best = 0
      for (let c = 1; c < centroids.length; c++) {
        if (labDistance(p, centroids[c]) < labDistance(p, centroids[best])) best = c
      }
      return best
    })
    for (let c = 0; c < centroids.length; c++) {
      const members = points.filter((_, i) => assignment[i] === c)
      if (members.length === 0) continue
      centroids[c] = [0, 1, 2].map((d) => members.reduce((sum, m) => sum + m[d], 0) / members.length) as Lab
    }
  }

  return centroids.map((centroid, c) => ({ centroid, size: assignment.filter((a) => a === c).length }))
}

function labToRgb([L, a, b]: Lab): RGB {
  const fy = (L + 16) / 116
  const fx = fy + a / 500
  const fz = fy - b / 200
  const inv = (t: number) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787)
  const x = inv(fx) * 0.95047
  const y = inv(fy)
  const z = inv(fz) * 1.08883
  const r = x * 3.2406 + y * -1.5372 + z * -0.4986
  const g = x * -0.9689 + y * 1.8758 + z * 0.0415
  const bl = x * 0.0557 + y * -0.204 + z * 1.057
  const gamma = (c: number) => (c > 0.0031308 ? 1.055 * c ** (1 / 2.4) - 0.055 : 12.92 * c)
  return [r, g, bl].map((c) => Math.max(0, Math.min(255, gamma(c) * 255))) as RGB
}
