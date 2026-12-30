import Link from 'next/link'
import { notFound } from 'next/navigation'
import ContentPage from '@/components/ContentPage'
import PlaceList from '@/components/PlaceList'
import PageFeedback from '@/components/PageFeedback'
import { getLastIndexedAt, getPlaceProperties } from '@/lib/db'
import { getPlaces } from '@/lib/places'
import { JsonLd, absoluteUrl, breadcrumbs, cityPath, countyPath, formatDate, mapPath, money, propertyPath } from '@/lib/seo'
import { pageMetadata } from '@/lib/site'

export const dynamicParams = false

export async function generateStaticParams() {
  const { cities } = await getPlaces()
  return [...cities.keys()].map((slug) => ({ slug }))
}

async function load(slug) {
  const { cities } = await getPlaces()
  const city = cities.get(slug)
  if (!city) return null
  const properties = await getPlaceProperties({ city: city.name })
  return { city, properties }
}

function stats(properties) {
  const rents = properties.map((p) => p.min_rent).filter((r) => r > 0)
  return {
    total: properties.length,
    affordable: properties.filter((p) => p.program !== 'Market Rate').length,
    withOpenings: properties.filter((p) => p.available_now > 0).length,
    minRent: rents.length ? Math.min(...rents) : null,
  }
}

function summary(name, s, counties) {
  const parts = [
    `There are ${s.total} apartment ${s.total === 1 ? 'property' : 'properties'} in ${name}, WA${
      counties.length ? ` (${counties.join(' and ')} County)` : ''
    } on Washington Affordable Housing Search, ${s.affordable} of them income-restricted or affordable.`,
  ]
  if (s.withOpenings) parts.push(`${s.withOpenings} have apartments listed as available now.`)
  if (s.minRent) parts.push(`The lowest listed rent is ${money(s.minRent)} a month.`)
  return parts.join(' ')
}

export async function generateMetadata({ params }) {
  const { slug } = await params
  const data = await load(slug)
  if (!data) return {}
  const { city, properties } = data
  const title = `Affordable apartments in ${city.name}, WA`
  return {
    ...pageMetadata({
      title,
      description: summary(city.name, stats(properties), [...city.counties]).slice(0, 300),
      path: cityPath(city.name),
    }),
    alternates: { canonical: cityPath(city.name) },
  }
}

export default async function CityPage({ params }) {
  const { slug } = await params
  const data = await load(slug)
  if (!data) notFound()
  const { city, properties } = data
  const counties = [...city.counties]
  const s = stats(properties)
  const indexedAt = await getLastIndexedAt()
  const path = cityPath(city.name)
  const affordable = properties.filter((p) => p.program !== 'Market Rate')
  const market = properties.filter((p) => p.program === 'Market Rate')

  return (
    <ContentPage
      current={path}
      title={`Affordable apartments in ${city.name}, WA`}
      subtitle={`Income-restricted and affordable housing in ${city.name}, with rents and openings.`}
      updated={indexedAt ? { iso: indexedAt, label: formatDate(indexedAt), prefix: 'Data indexed' } : undefined}
    >
      <JsonLd
        data={[
          {
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            name: `Affordable apartments in ${city.name}, WA`,
            url: absoluteUrl(path),
            numberOfItems: properties.length,
            itemListElement: properties.slice(0, 100).map((p, i) => ({
              '@type': 'ListItem',
              position: i + 1,
              url: absoluteUrl(propertyPath(p)),
              name: p.building_name,
            })),
          },
          breadcrumbs([
            ['Washington', '/cities'],
            ...(counties.length === 1 ? [[`${counties[0]} County`, countyPath(counties[0])]] : []),
            [city.name, path],
          ]),
        ]}
      />
      <div className="content-prose mt-8">
        <p>{summary(city.name, s, counties)}</p>
        <div className="btn-row">
          <Link className="btn btn-primary" href={mapPath({ city: city.name })}>
            Search {city.name} on the map
          </Link>
          {counties.map((c) => (
            <Link key={c} className="btn btn-secondary" href={countyPath(c)}>
              {c} County
            </Link>
          ))}
        </div>

        {affordable.length > 0 && (
          <>
            <h2>Income-restricted and affordable properties</h2>
            <p>
              Rents are capped for households under an income limit, set as a share of the area
              median income (AMI). Open a property for its limits and how to apply.
            </p>
            <PlaceList properties={affordable} />
          </>
        )}

        {market.length > 0 && (
          <>
            <h2>Other apartments with listed prices</h2>
            <p>Market-rate apartments from property listing sites, for comparison.</p>
            <PlaceList properties={market} />
          </>
        )}

        <h2>Before you apply</h2>
        <p>
          Read <Link className="link" href="/guides/how-to-apply">how to apply for affordable housing</Link>
          {city.name === 'Seattle' ? (
            <>
              {' '}and{' '}
              <Link className="link" href="/guides/seattle-income-limits">Seattle&rsquo;s income limits</Link>
            </>
          ) : null}
          . Prices and availability come from public sources and change often, so confirm with each
          property.
        </p>
        <PageFeedback kind="city" />
      </div>
    </ContentPage>
  )
}
