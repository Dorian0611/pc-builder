// Last check before a shop's price is accepted: can this product really be this part?
//
// Matching goes by part numbers, and some are far too generic ("A5 Black", "N2", "SP750") or
// simply wrong in OpenDB (a 2×16 GB kit carrying the code of the 2×8 GB one). So the product's
// name (from its URL) has to mention the part's brand and must not contradict its main
// specification. When in doubt there is no price: a missing price is better than a wrong one.

import { nameHasBrand } from './match.mjs'

/** Prices the owner entered or linked part by part: nothing to second-guess. */
export const CURATED_SOURCES = new Set(['manual', 'arukereso', 'argep'])

/** Things sold under the same brand and code as the part, that are not the part. */
const NOT_THE_PART = {
  motherboard: /\bio shield\b|\btakarolemez\b/,
  memory: /\bso ?dimm\b|\bnotebook\b|\blaptop\b/,
  storage: /\busb\b|\bgame drive\b|\bkulso\b|\bexternal\b|\bdocking\b/,
  case: /\bcase fan\b|\brouter\b|\bheadset\b/,
  cooler: /\brouter\b|\baccess point\b/,
}

/** Product name in plain lowercase words, from a product URL. */
export function urlWords(url) {
  try {
    return decodeURIComponent(new URL(url).pathname)
      .toLowerCase()
      .replace(/\.html?$/, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
  } catch {
    return ''
  }
}

/** Kit layouts ("2x16gb") and plain sizes ("32gb", "32 gb") in a memory product's name. */
function memoryFits(p, text) {
  const total = p.modules * p.moduleSizeGb
  const kits = [...text.matchAll(/\b(\d)x ?(\d{1,3}) ?gb\b/g)].map((m) => [Number(m[1]), Number(m[2])])
  if (kits.length) return kits.some(([n, size]) => n === p.modules && size === p.moduleSizeGb)
  const sizes = [...text.matchAll(/\b(\d{1,3}) ?gb\b/g)].map((m) => Number(m[1]))
  return sizes.length === 0 || sizes.includes(total)
}

function storageFits(p, text) {
  const sizes = []
  for (const m of text.matchAll(/\b(?:(\d) )?(\d+) ?(tb|gb)\b/g)) {
    const unit = m[3] === 'tb' ? 1000 : 1
    sizes.push(Number(m[2]) * unit)
    if (m[1]) sizes.push(Number(`${m[1]}.${m[2]}`) * unit) // "1-92tb"
  }
  // "6gb" is the SATA speed, "240tb" a typo
  const real = sizes.filter((s) => s >= 100 && s <= 100_000)
  return real.length === 0 || real.some((s) => Math.abs(s - p.capacityGb) <= p.capacityGb * 0.1)
}

/** Radiator size of a liquid cooler; fan sizes ("2x120mm", "120 mm") don't count. */
function radiatorFits(p, text) {
  if (!p.radiatorMm) return true
  const bare = text.replace(/\b\d ?x ?\d{3}( ?mm)?\b/g, ' ').replace(/\b1[24]0 ?mm\b/g, ' ')
  const sizes = [...bare.matchAll(/(?<!\d)(120|140|240|280|360|420)(?!\d)/g)].map((m) => Number(m[1]))
  return sizes.length === 0 || sizes.includes(p.radiatorMm)
}

function wattageFits(p, text) {
  const watts = [...text.matchAll(/\b(\d{3,4}) ?w\b/g)].map((m) => Number(m[1]))
  return watts.length === 0 || watts.includes(p.wattage)
}

/**
 * @param {Record<string, any>} part  from public/data
 * @param {string} url                the shop's product page
 * @param {{ brand?: boolean }} [opts]  brand: false = don't require the brand (foreign shops, whose
 *   pages are already confirmed by MPN/EAN and whose URLs may leave it out)
 */
export function offerFitsPart(part, url, { brand = true } = {}) {
  const text = urlWords(url)
  if (!text) return true // nothing to judge by
  if (brand && !nameHasBrand(text, part.brand)) return false
  if (NOT_THE_PART[part.category]?.test(text)) return false
  switch (part.category) {
    case 'memory':
      return memoryFits(part, text)
    case 'storage':
      return storageFits(part, text)
    case 'cooler':
      return radiatorFits(part, text)
    case 'psu':
      return wattageFits(part, text)
    default:
      return true
  }
}

/**
 * Drops stored prices that point to a product that is not the part (accepted before the
 * check existed). The whole block goes, even if only one of its shops is wrong: the median
 * can't be taken apart, and the next run brings the good price back.
 * @param {Record<string, any>} prices  prices.json
 * @param {(id: string) => Record<string, any> | undefined} partOf
 */
export function dropMisfits(prices, partOf) {
  const kept = {}
  const dropped = []
  for (const [id, p] of Object.entries(prices)) {
    const part = partOf(id)
    const wrong = part && (p.links ?? []).some((l) => !CURATED_SOURCES.has(l.source) && !offerFitsPart(part, l.url))
    if (wrong) dropped.push(id)
    else kept[id] = p
  }
  return { kept, dropped }
}
