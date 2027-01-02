import { describe, expect, it } from 'vitest'
import { dropMisfits, offerFitsPart } from '../../scripts/prices/fits.mjs'

const pcx = (slug: string) => `https://www.pcx.hu/${slug}-123456`
const kit = (brand: string, modules: number, moduleSizeGb: number) => ({ category: 'memory', brand, modules, moduleSizeGb })

describe('offerFitsPart – real wrong matches from 2026-12', () => {
  it('another brand with the same short code', () => {
    const wrong: [string, string, string][] = [
      ['case', 'InWin', 'oneodio-focus-a5-hybrid-anc-bluetooth-headset-black-a5-black'],
      ['case', 'Jonsbo', 'hoco-n2-halozati-tolto-usb-aljzat-10w-gyorstolto-feher-n2-white'],
      ['case', 'Antec', 'tp-link-wireless-router-gigabit-5g-ax3000-dual-band-archer-nx500'],
      ['cooler', 'Vetroo', 'ubiquiti-wireless-access-point-dualband-u6-pro'],
      ['motherboard', 'MSI', 'maxsun-terminator-z890-a-wifi-desktop-alaplap-atx-ms-terminator-z890-a-wifi'],
    ]
    for (const [category, brand, slug] of wrong) expect(offerFitsPart({ category, brand }, pcx(slug)), slug).toBe(false)
  })
  it('same brand, but an accessory', () => {
    expect(offerFitsPart({ category: 'motherboard', brand: 'Supermicro' }, pcx('supermicro-io-shield-for-x11scz-f-in-sc510-chasis'))).toBe(false)
  })
  it('memory: other capacity, or laptop memory', () => {
    expect(offerFitsPart(kit('Patriot', 2, 16), pcx('patriot-16gb-ddr4-3200mhz-kit-2x8gb-signature-premium-psp416g3200kh1'))).toBe(false)
    expect(offerFitsPart(kit('Patriot', 2, 16), pcx('patriot-memory-viper-venom-rgb-ddr5-6000-mt-s-cl36-16-gb-2x8-gb-pvvr516g600c36k'))).toBe(false)
    expect(offerFitsPart(kit('TEAMGROUP', 1, 8), pcx('teamgroup-elite-so-dimm-8gb-2666mhz-ddr4-memoria-ted48g2666c19-s01'))).toBe(false)
  })
  it('storage and radiator size', () => {
    expect(offerFitsPart({ category: 'storage', brand: 'Western Digital', capacityGb: 2000 }, pcx('western-digital-2-5-usb-3-2-hdd-4tb-p10-game-drive'))).toBe(false)
    expect(offerFitsPart({ category: 'cooler', brand: 'MSI', radiatorMm: 240 }, pcx('msi-mag-coreliquid-e360-white'))).toBe(false)
    expect(offerFitsPart({ category: 'cooler', brand: 'ID-COOLING', radiatorMm: 360 }, pcx('id-cooling-fx120-argb-vizhutes'))).toBe(false)
  })
})

describe('offerFitsPart – good matches stay', () => {
  it('brand spellings', () => {
    expect(offerFitsPart({ category: 'storage', brand: 'SanDisk', capacityGb: 1000 }, pcx('western-digital-1tb-m-2-2280-nvme-sn5100-blue'))).toBe(true)
    expect(offerFitsPart({ category: 'motherboard', brand: 'ASUS' }, pcx('tuf-gaming-b860-plus-wifi-alaplap'))).toBe(true)
    expect(offerFitsPart({ category: 'case', brand: 'Inter-Tech' }, pcx('argus-gamer-szamitogephaz-x-908-infini2-fekete'))).toBe(true)
  })
  it('accents: Alpenföhn is "alpenfohn" in a URL', () => {
    expect(offerFitsPart({ category: 'cooler', brand: 'Alpenföhn' }, pcx('alpenfohn-panorama-2-processzor-huto'))).toBe(true)
  })
  it('sizes, fans and speeds in the name are not taken for the capacity', () => {
    expect(offerFitsPart(kit('G.SKILL', 2, 16), pcx('g-skill-trident-z5-ddr5-6000mt-s-cl26-32gb-kit-2x16gb'))).toBe(true)
    expect(offerFitsPart({ category: 'storage', brand: 'ADATA', capacityGb: 1000 }, pcx('adata-ssd-m-2-2280-1tb-legend-860'))).toBe(true)
    expect(offerFitsPart({ category: 'cooler', brand: 'Zalman', radiatorMm: 240 }, pcx('zalman-alpha2-a24-komplett-vizhutorendszer-2x120mm-argb'))).toBe(true)
    expect(offerFitsPart({ category: 'storage', brand: 'Seagate', capacityGb: 24000 }, 'https://pcland.hu/240tb-seagate-st24000dm001-barracuda-225332')).toBe(true)
  })
  it('foreign shops: the brand may be missing from the URL, the size still has to match', () => {
    expect(offerFitsPart({ category: 'case', brand: 'InWin' }, 'https://shop.nl/a5-black', { brand: false })).toBe(true)
    expect(offerFitsPart(kit('X', 2, 16), 'https://shop.nl/kit-2x8gb', { brand: false })).toBe(false)
  })
})

describe('dropMisfits', () => {
  it('removes stored prices of other products, keeps the rest and hand-entered ones', () => {
    const parts: Record<string, object> = { a: { category: 'case', brand: 'InWin' }, b: { category: 'case', brand: 'Zalman' } }
    const wrong = { source: 'pcx', url: pcx('oneodio-focus-a5-black') }
    const { kept, dropped } = dropMisfits(
      { a: { links: [wrong] }, b: { links: [{ source: 'pcx', url: pcx('zalman-t6-fekete') }] }, unknown: { links: [wrong] } },
      (id: string) => parts[id],
    )
    expect(dropped).toEqual(['a'])
    expect(Object.keys(kept)).toEqual(['b', 'unknown'])
    expect(dropMisfits({ a: { links: [{ ...wrong, source: 'manual' }] } }, (id: string) => parts[id]).dropped).toEqual([])
  })
})
