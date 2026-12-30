import { getLastIndexedAt, getPropertyIndex } from '@/lib/db'
import { GUIDES } from '@/lib/guides'
import { getPlaces } from '@/lib/places'
import { absoluteUrl, cityPath, countyPath, propertyPath } from '@/lib/seo'

export default async function sitemap() {
  const [properties, { cities, counties }, indexedAt] = await Promise.all([
    getPropertyIndex(),
    getPlaces(),
    getLastIndexedAt(),
  ])
  const dataDate = indexedAt ? new Date(indexedAt) : new Date()
  const legal = new Date('2026-12-30')
  const entry = (path, lastModified, priority) => ({ url: absoluteUrl(path), lastModified, priority })

  return [
    entry('/', dataDate, 1),
    entry('/cities', dataDate, 0.9),
    entry('/guides', legal, 0.7),
    ...GUIDES.map((g) => entry(g.path, legal, 0.8)),
    ...[...cities.values()].map((c) => entry(cityPath(c.name), dataDate, 0.8)),
    ...[...counties.values()].map((c) => entry(countyPath(c.name), dataDate, 0.7)),
    ...properties.map((p) => entry(propertyPath(p), dataDate, 0.6)),
    ...['/about', '/contact', '/privacy', '/terms', '/disclaimer', '/accessibility', '/copyright'].map(
      (p) => entry(p, legal, 0.3)
    ),
  ]
}
