import { getPlaceSummaries } from '@/lib/db'
import { isPlaceName, slugify } from '@/lib/seo'

/**
 * Cities and counties that get their own page, keyed by slug. A city name
 * that appears in more than one county is merged into one page per city.
 */
export async function getPlaces() {
  const rows = await getPlaceSummaries()
  const cities = new Map()
  const counties = new Map()
  let total = 0
  for (const r of rows) {
    total += r.properties
    if (isPlaceName(r.city)) {
      const slug = slugify(r.city)
      const c = cities.get(slug) || { slug, name: r.city, counties: new Set(), properties: 0, affordable: 0, withOpenings: 0 }
      if (r.county) c.counties.add(r.county)
      c.properties += r.properties
      c.affordable += r.affordable
      c.withOpenings += r.with_openings
      cities.set(slug, c)
    }
    if (isPlaceName(r.county)) {
      const slug = slugify(r.county)
      const c = counties.get(slug) || { slug, name: r.county, cities: new Map(), properties: 0, affordable: 0, withOpenings: 0 }
      if (isPlaceName(r.city)) c.cities.set(r.city, (c.cities.get(r.city) || 0) + r.properties)
      c.properties += r.properties
      c.affordable += r.affordable
      c.withOpenings += r.with_openings
      counties.set(slug, c)
    }
  }
  return { cities, counties, total }
}
