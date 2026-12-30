import Link from 'next/link'
import { notFound, permanentRedirect } from 'next/navigation'
import ContentPage from '@/components/ContentPage'
import PageFeedback from '@/components/PageFeedback'
import TrackedLink from '@/components/TrackedLink'
import {
  getLastIndexedAt,
  getNeighbors,
  getPropertyById,
  getPropertyIndex,
} from '@/lib/db'
import {
  JsonLd,
  PROGRAM_PHRASE,
  absoluteUrl,
  breadcrumbs,
  cityPath,
  countyPath,
  formatDate,
  isPlaceName,
  mapPath,
  money,
  propertyIdFromSlug,
  propertyPath,
  unitLabel,
} from '@/lib/seo'
import { pageMetadata } from '@/lib/site'

// Rendered on a property's first visit, then cached at the CDN for the life
// of the deploy (each deploy ships a new database). Pre-rendering all ~2,900
// at build time would add hundreds of megabytes to every deploy; the busiest
// city's properties are pre-rendered so they are instant from the start.
export const revalidate = false
export const dynamicParams = true

export async function generateStaticParams() {
  const rows = await getPropertyIndex()
  return rows
    .filter((p) => p.city === 'Seattle')
    .slice(0, 200)
    .map((p) => ({ slug: propertyPath(p).slice('/property/'.length) }))
}

async function load(slug) {
  const id = propertyIdFromSlug(slug)
  return id ? getPropertyById(id) : null
}

const safeUrl = (value) => {
  try {
    const raw = String(value || '').trim()
    if (!raw) return null
    const url = new URL(/^www\./i.test(raw) ? `https://${raw}` : raw)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

const place = (p) => [p.address, p.city && `${p.city}, WA`].filter(Boolean).join(', ')

function incentives(p) {
  const a = p.affordable
  if (!a) return []
  return [
    a.has_mfte && 'MFTE (Multifamily Tax Exemption)',
    a.has_mha && 'MHA (Mandatory Housing Affordability)',
    a.has_iz && 'Incentive Zoning',
  ].filter(Boolean)
}

/** One plain sentence a search engine or an AI answer can quote as is. */
function summary(p, stats) {
  const kind = PROGRAM_PHRASE[p.program] || 'rental'
  const parts = [
    `${p.building_name} is a ${kind} apartment property at ${place(p)}${
      p.county ? `, in ${p.county} County` : ''
    }.`,
  ]
  if (p.income_restricted_units > 0 && p.total_units > 0) {
    parts.push(
      `${p.income_restricted_units} of its ${p.total_units} units are income-restricted${
        p.amis ? `, for households earning ${p.amis} of the area median income (AMI)` : ''
      }.`
    )
  } else if (p.total_units > 0) {
    parts.push(`It has ${p.total_units} units.`)
  }
  if (stats.count) {
    parts.push(
      `${stats.count} apartment${stats.count === 1 ? ' is' : 's are'} listed${
        stats.minRent ? `, from ${money(stats.minRent)} a month` : ''
      }${stats.now ? `, with ${stats.now} available now` : ''}.`
    )
  }
  return parts.join(' ')
}

function unitStats(units) {
  const priced = units.map((u) => u.rent_min).filter((r) => r > 0)
  return {
    count: units.length,
    now: units.filter((u) => u.availability_status === 'now').length,
    minRent: priced.length ? Math.min(...priced) : null,
  }
}

export async function generateMetadata({ params }) {
  const { slug } = await params
  const p = await load(slug)
  if (!p) return {}
  const stats = unitStats(p.units)
  const title = `${p.building_name}, ${p.city || 'Washington'}`
  const description = summary(p, stats).slice(0, 300)
  return {
    ...pageMetadata({ title, description, path: propertyPath(p) }),
    alternates: { canonical: propertyPath(p) },
  }
}

export default async function PropertyPage({ params }) {
  const { slug } = await params
  const p = await load(slug)
  if (!p) notFound()
  const canonical = propertyPath(p)
  if (`/property/${slug}` !== canonical) permanentRedirect(canonical)

  const [neighbors, indexedAt] = await Promise.all([getNeighbors(p), getLastIndexedAt()])
  const stats = unitStats(p.units)
  const website = safeUrl(p.website)
  const programs = incentives(p)
  const asOf = formatDate(indexedAt)
  const hasCity = isPlaceName(p.city)
  const hasCounty = isPlaceName(p.county)

  const facts = [
    ['Address', place(p)],
    ['Neighborhood', p.neighborhood && p.neighborhood !== p.city ? p.neighborhood : null],
    ['County', p.county ? `${p.county} County` : null],
    ['Type', p.program],
    ['Programs', programs.join(', ') || null],
    ['Income limits', p.amis ? `${p.amis} of area median income (AMI)` : null],
    [
      'Units',
      p.total_units > 0
        ? p.income_restricted_units > 0
          ? `${p.income_restricted_units} of ${p.total_units} income-restricted`
          : String(p.total_units)
        : null,
    ],
    ['Unit types', p.br_types || null],
    ['Management', p.owner_management || null],
    ['Phone', p.phone || null],
  ].filter(([, v]) => v)

  const structured = [
    {
      '@context': 'https://schema.org',
      '@type': 'ApartmentComplex',
      name: p.building_name,
      url: absoluteUrl(canonical),
      description: summary(p, stats),
      address: {
        '@type': 'PostalAddress',
        streetAddress: p.address || undefined,
        addressLocality: p.city || undefined,
        addressRegion: 'WA',
        addressCountry: 'US',
      },
      ...(p.lat && p.long
        ? { geo: { '@type': 'GeoCoordinates', latitude: p.lat, longitude: p.long } }
        : {}),
      ...(p.phone ? { telephone: p.phone } : {}),
      ...(website ? { sameAs: [website] } : {}),
      ...(p.total_units > 0 ? { numberOfAccommodationUnits: p.total_units } : {}),
    },
    breadcrumbs([
      ['Washington', '/cities'],
      ...(hasCounty ? [[`${p.county} County`, countyPath(p.county)]] : []),
      ...(hasCity ? [[p.city, cityPath(p.city)]] : []),
      [p.building_name, canonical],
    ]),
  ]

  return (
    <ContentPage
      current={canonical}
      title={p.building_name}
      subtitle={place(p)}
      updated={indexedAt ? { iso: indexedAt, label: asOf, prefix: 'Data indexed' } : undefined}
    >
      <JsonLd data={structured} />
      <div className="content-prose mt-8">
        <p>{summary(p, stats)}</p>

        <div className="btn-row">
          <Link className="btn btn-primary" href={mapPath({ place: p.id })}>
            Open on the map
          </Link>
          {website && (
            <TrackedLink
              className="btn btn-secondary"
              href={website}
              target="_blank"
              rel="noopener noreferrer nofollow"
              event="property_website_clicked"
              props={{ source: 'property_page' }}
            >
              Property website
            </TrackedLink>
          )}
        </div>

        <h2>Details</h2>
        <dl className="facts">
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>

        {p.units.length > 0 && (
          <>
            <h2>Listed apartments</h2>
            <p>
              Listings found on the property&rsquo;s public pages{asOf ? ` as of ${asOf}` : ''}.
              Prices and availability change often, so confirm with the property.
            </p>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Apartment</th>
                    <th scope="col">Size</th>
                    <th scope="col">Rent</th>
                    <th scope="col">Availability</th>
                  </tr>
                </thead>
                <tbody>
                  {p.units.slice(0, 60).map((u) => (
                    <tr key={u.id}>
                      <td>{unitLabel(u.unit_type)}</td>
                      <td>{u.sqft > 0 ? `${u.sqft} sq ft` : '—'}</td>
                      <td>
                        {money(u.rent_min)
                          ? u.rent_max > u.rent_min
                            ? `${money(u.rent_min)}–${money(u.rent_max)}`
                            : money(u.rent_min)
                          : '—'}
                      </td>
                      <td>
                        {u.availability_status === 'now'
                          ? 'Available now'
                          : u.availability_status === 'future' && u.available_date
                            ? `From ${formatDate(u.available_date)}`
                            : u.availability_status === 'waitlist'
                              ? 'Waitlist'
                              : 'Ask the property'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {p.qualifications?.length > 0 && (
          <>
            <h2>Who qualifies</h2>
            <p>
              Maximum rent and maximum household income for this building&rsquo;s income-restricted
              units, from the City of Seattle&rsquo;s published limits.
            </p>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Unit</th>
                    <th scope="col">Program</th>
                    <th scope="col">AMI</th>
                    <th scope="col">Max rent</th>
                    <th scope="col">Max income, 1 person</th>
                    <th scope="col">2 people</th>
                    <th scope="col">3 people</th>
                    <th scope="col">4 people</th>
                  </tr>
                </thead>
                <tbody>
                  {p.qualifications.map((q, i) => (
                    <tr key={i}>
                      <td>{q.bedroom}</td>
                      <td>{q.program}</td>
                      <td>{q.ami_pct}%</td>
                      <td>{money(q.max_rent) || '—'}</td>
                      <td>{money(q.income_limit_1) || '—'}</td>
                      <td>{money(q.income_limit_2) || '—'}</td>
                      <td>{money(q.income_limit_3) || '—'}</td>
                      <td>{money(q.income_limit_4) || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              See <Link className="link" href="/guides/seattle-income-limits">Seattle income limits</Link> for
              how these numbers work.
            </p>
          </>
        )}

        <h2>How to apply</h2>
        <p>
          Contact the property directly{p.phone ? ` at ${p.phone}` : ''}
          {website ? ' or through its website' : ''} and ask about income-restricted
          apartments and current openings. This site does not take applications. Read{' '}
          <Link className="link" href="/guides/how-to-apply">how to apply for affordable housing</Link>{' '}
          for what to prepare.
        </p>

        {neighbors.length > 0 && (
          <>
            <h2>More affordable housing in {p.city}</h2>
            <ul>
              {neighbors.map((n) => (
                <li key={n.id}>
                  <Link className="link" href={propertyPath(n)}>
                    {n.building_name}
                  </Link>
                  {n.address ? ` · ${n.address}` : ''}
                </li>
              ))}
            </ul>
            {hasCity && (
              <p>
                <Link className="link" href={cityPath(p.city)}>
                  All affordable housing in {p.city}
                </Link>
                {hasCounty && (
                  <>
                    {' · '}
                    <Link className="link" href={countyPath(p.county)}>
                      {p.county} County
                    </Link>
                  </>
                )}
              </p>
            )}
          </>
        )}

        <PageFeedback kind="property" />

        <p className="text-13 text-muted">
          Information comes from public sources and the property&rsquo;s own pages, and may be out
          of date. Manage this property or spotted an error?{' '}
          <Link className="link" href="/contact">
            Request a correction or removal
          </Link>
          .
        </p>
      </div>
    </ContentPage>
  )
}
