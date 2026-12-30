import Link from 'next/link'
import ContentPage from '@/components/ContentPage'
import { getPlaces } from '@/lib/places'
import { JsonLd, breadcrumbs, cityPath, countyPath, slugify } from '@/lib/seo'
import { pageMetadata } from '@/lib/site'

export const metadata = {
  ...pageMetadata({
    title: 'Affordable housing by city and county in Washington',
    description:
      'Browse income-restricted and affordable apartments in every Washington city and county we cover, from Seattle and Tacoma to Spokane and Yakima.',
    path: '/cities',
  }),
  alternates: { canonical: '/cities' },
}

export default async function CitiesPage() {
  const { cities, counties, total } = await getPlaces()
  const byCounty = [...counties.values()].sort((a, b) => a.name.localeCompare(b.name))
  const top = [...cities.values()].sort((a, b) => b.properties - a.properties).slice(0, 12)

  return (
    <ContentPage
      current="/cities"
      title="Affordable housing by city and county"
      subtitle={`${total.toLocaleString('en-US')} apartment properties in ${cities.size} Washington cities and ${counties.size} counties.`}
    >
      <JsonLd data={breadcrumbs([['Washington', '/cities']])} />
      <div className="content-prose mt-8">
        <h2>Largest cities</h2>
        <ul>
          {top.map((c) => (
            <li key={c.slug}>
              <Link className="link" href={cityPath(c.name)}>
                {c.name}
              </Link>{' '}
              · {c.properties} properties, {c.affordable} income-restricted or affordable
            </li>
          ))}
        </ul>

        <h2>By county</h2>
        {byCounty.map((county) => (
          <section key={county.slug}>
            <h3>
              <Link className="link" href={countyPath(county.name)}>
                {county.name} County
              </Link>{' '}
              <span className="text-13 font-normal text-muted">· {county.properties} properties</span>
            </h3>
            <p className="text-13">
              {[...county.cities.keys()]
                .filter((c) => cities.has(slugify(c)))
                .sort()
                .map((c, i) => (
                  <span key={c}>
                    {i > 0 && ' · '}
                    <Link className="link" href={cityPath(c)}>
                      {c}
                    </Link>
                  </span>
                ))}
            </p>
          </section>
        ))}
      </div>
    </ContentPage>
  )
}
