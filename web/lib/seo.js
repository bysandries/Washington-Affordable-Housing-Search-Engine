/**
 * URLs and structured data for the crawlable pages (property, city, county
 * and guide pages, the sitemap and llms.txt). One place decides every path,
 * so internal links, canonicals and the sitemap always agree.
 */

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://washington-affordable-housing-search.vercel.app'
).replace(/\/$/, '')

export const absoluteUrl = (path) => `${SITE_URL}${path}`

/** "Mount Vernon" -> "mount-vernon"; accents and punctuation drop out. */
export function slugify(text) {
  return String(text || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

/**
 * /property/101-broadway-6003002110. The id at the end is what resolves the
 * page; the name is for people and search engines, so a renamed building
 * keeps working (the page redirects to its current slug).
 */
// Scraped buildings have negative ids; they are written "n123" so the slug
// keeps single dashes (101-broadway-n123, not 101-broadway--123).
const idToken = (id) => (Number(id) < 0 ? `n${Math.abs(Number(id))}` : String(id))

export const propertyPath = (p) =>
  `/property/${[slugify(p.building_name), idToken(p.id)].filter(Boolean).join('-')}`

export function propertyIdFromSlug(slug) {
  const m = /(?:^|-)(n?)(\d{1,16})$/.exec(String(slug || ''))
  return m ? (m[1] ? -Number(m[2]) : Number(m[2])) : null
}

/** A city or county name a page can be made for (skips "Multiple, per Site"). */
export const isPlaceName = (name) => /^[A-Za-z][A-Za-z .'-]*$/.test(String(name || '').trim())

export const cityPath = (city) => `/city/${slugify(city)}`
export const countyPath = (county) => `/county/${slugify(county)}`

/** Home page, opened on one property or filtered to one city. */
export const mapPath = ({ place, city } = {}) =>
  place ? `/?place=${place}` : city ? `/?city=${encodeURIComponent(city)}` : '/'

/**
 * A JSON-LD block. "<" is escaped so no value from the data can close the
 * script element early.
 */
export function JsonLd({ data }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  )
}

export const breadcrumbs = (items) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, path], i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name,
    item: absoluteUrl(path),
  })),
})

export const money = (n) => (n > 0 ? `$${Math.round(n).toLocaleString('en-US')}` : null)

export const UNIT_LABELS = {
  micro: 'Micro',
  studio: 'Studio',
  '1br': '1 Bed',
  '2br': '2 Bed',
  '3br': '3 Bed',
  '4br': '4 Bed',
}
export const unitLabel = (type) => UNIT_LABELS[type] || (type && type !== 'unknown' ? type : 'Apartment')

/** "2026-01-05" -> "Jan 5, 2026". */
export function formatDate(iso) {
  const d = iso ? new Date(String(iso).length === 10 ? `${iso}T12:00:00` : iso) : null
  if (!d || Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

/** "Mixed Market and Affordable" -> a phrase that reads in a sentence. */
export const PROGRAM_PHRASE = {
  'Fully Affordable': 'fully affordable',
  'Mixed Market and Affordable': 'mixed-income',
  'Market Rate': 'market-rate',
}
