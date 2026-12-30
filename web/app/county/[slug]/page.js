import Link from 'next/link'
import { notFound } from 'next/navigation'
import ContentPage from '@/components/ContentPage'
import PlaceList from '@/components/PlaceList'
import { getLastIndexedAt, getPlaceProperties } from '@/lib/db'
import { getPlaces } from '@/lib/places'
import { JsonLd, absoluteUrl, breadcrumbs, cityPath, countyPath, formatDate, isPlaceName, money, propertyPath } from '@/lib/seo'
import { pageMetadata } from '@/lib/site'

export const dynamicParams = false

export async function generateStaticParams() {
  const { counties } = await getPlaces()
  return [...counties.keys()].map((slug) => ({ slug }))
}

async function load(slug) {
  const { counties } = await getPlaces()
  const county = counties.get(slug)
  if (!county) return null
  const properties = await getPlaceProperties({ county: county.name })
  return { county, properties }
}

function summary(county, properties) {
  const rents = properties.map((p) => p.min_rent).filter((r) => r > 0)
  const affordable = properties.filter((p) => p.program !== 'Market Rate').length
  const open = properties.filter((p) => p.available_now > 0).length
  const parts = [
    `${county.name} County, WA has ${properties.length} apartment ${
      properties.length === 1 ? 'property' : 'properties'
    } on Washington Affordable Housing Search across ${county.cities.size} ${
      county.cities.size === 1 ? 'city' : 'cities'
    }, ${affordable} of them income-restricted or affordable.`,
  ]
  if (open) parts.push(`${open} have apartments listed as available now.`)
  if (rents.length) parts.push(`The lowest listed rent is ${money(Math.min(...rents))} a month.`)
  return parts.join(' ')
}

export async function generateMetadata({ params }) {
  const { slug } = await params
  const data = await load(slug)
  if (!data) return {}
  const path = countyPath(data.county.name)
  return {
    ...pageMetadata({
      title: `Affordable housing in ${data.county.name} County, WA`,
      description: summary(data.county, data.properties).slice(0, 300),
      path,
    }),
    alternates: { canonical: path },
  }
}

export default async function CountyPage({ params }) {
  const { slug } = await params
  const data = await load(slug)
  if (!data) notFound()
  const { county, properties } = data
  const indexedAt = await getLastIndexedAt()
  const path = countyPath(county.name)
  const cities = [...county.cities.entries()].sort((a, b) => b[1] - a[1])

  return (
    <ContentPage
      current={path}
      title={`Affordable housing in ${county.name} County, WA`}
      subtitle={`Income-restricted and affordable apartments across ${county.name} County.`}
      updated={indexedAt ? { iso: indexedAt, label: formatDate(indexedAt), prefix: 'Data indexed' } : undefined}
    >
      <JsonLd
        data={[
          {
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            name: `Affordable housing in ${county.name} County, WA`,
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
            [`${county.name} County`, path],
          ]),
        ]}
      />
      <div className="content-prose mt-8">
        <p>{summary(county, properties)}</p>

        <h2>Cities</h2>
        <ul>
          {cities.filter(([c]) => isPlaceName(c)).map(([c, n]) => (
            <li key={c}>
              <Link className="link" href={cityPath(c)}>
                {c}
              </Link>{' '}
              · {n} {n === 1 ? 'property' : 'properties'}
            </li>
          ))}
        </ul>

        <h2>All properties</h2>
        <PlaceList properties={properties} showCity />
      </div>
    </ContentPage>
  )
}
