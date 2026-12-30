import Link from 'next/link'
import ContentPage from '@/components/ContentPage'
import { getLimitSchedules } from '@/lib/db'
import { GUIDES } from '@/lib/guides'
import { JsonLd, breadcrumbs, cityPath, money } from '@/lib/seo'
import { pageMetadata } from '@/lib/site'

const GUIDE = GUIDES[0]

export const metadata = {
  ...pageMetadata({ title: GUIDE.short, description: GUIDE.description, path: GUIDE.path }),
  alternates: { canonical: GUIDE.path },
}

const SCHEDULES = [
  {
    key: 'MFTE_P7',
    name: 'MFTE Program 7',
    note: 'Buildings that entered the Multifamily Tax Exemption program under its newer rules (P7).',
  },
  {
    key: 'MFTE_P6',
    name: 'MFTE Program 6',
    note: 'Buildings that entered the Multifamily Tax Exemption program under its earlier rules (P6).',
  },
  {
    key: 'MILU',
    name: 'MHA and Incentive Zoning',
    note: 'Affordable units required by Mandatory Housing Affordability (MHA) or built through Incentive Zoning.',
  },
]

const SIZES = [1, 2, 3, 4, 5, 6]
const UNIT_SIZES = ['0-Bedroom', '1-Bedroom', '2-Bedroom', '3-Bedroom', '4-Bedroom']
const unitName = (s) => (s === '0-Bedroom' ? 'Studio' : s.replace('-', ' '))

function group(rows, key) {
  const out = new Map()
  for (const r of rows) {
    if (!out.has(r.ami_pct)) out.set(r.ami_pct, {})
    out.get(r.ami_pct)[r[key]] = r
  }
  return [...out.entries()].sort((a, b) => a[0] - b[0])
}

export default async function SeattleIncomeLimitsPage() {
  const { income, rent } = await getLimitSchedules()
  const effective = income[0]?.effective_date
  const parsed = effective ? new Date(`${effective} 12:00 UTC`) : null
  const effectiveIso = parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString().slice(0, 10) : null
  const p7 = income.filter((r) => r.program === 'MFTE_P7')
  const at = (ami, size) => p7.find((r) => r.ami_pct === ami && r.family_size === size)?.max_income
  const example = [at(60, 1), at(60, 2), at(80, 1), at(80, 4)]

  const faq = [
    {
      q: 'What is AMI?',
      a: 'AMI is the area median income: the middle household income for the Seattle area, adjusted for household size. An apartment "at 60% AMI" is for households earning up to 60% of that figure.',
    },
    {
      q: 'What is MFTE?',
      a: "MFTE is Seattle's Multifamily Property Tax Exemption program. Building owners receive a property tax exemption in exchange for renting a share of their apartments at capped rents to households under the income limit.",
    },
    ...(example[0]
      ? [
          {
            q: 'How much can I earn to qualify for a 60% AMI apartment in Seattle?',
            a: `Under the ${effective || 'current'} MFTE Program 7 limits, up to ${money(example[0])} a year for one person and ${money(example[1])} for two people.`,
          },
        ]
      : []),
  ]

  return (
    <ContentPage
      current={GUIDE.path}
      title={GUIDE.title}
      subtitle="Maximum household income and rent, by household size and AMI level."
      updated={effectiveIso ? { iso: effectiveIso, label: effective, prefix: 'Limits effective' } : undefined}
    >
      <JsonLd
        data={[
          {
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: faq.map(({ q, a }) => ({
              '@type': 'Question',
              name: q,
              acceptedAnswer: { '@type': 'Answer', text: a },
            })),
          },
          breadcrumbs([
            ['Guides', '/guides'],
            [GUIDE.short, GUIDE.path],
          ]),
        ]}
      />
      <div className="content-prose mt-8">
        {example[0] ? (
          <p>
            <strong>
              In Seattle, a one-person household can earn up to {money(example[0])} a year to qualify
              for an MFTE apartment set at 60% of the area median income (AMI), and up to{' '}
              {money(example[2])} at 80% AMI.
            </strong>{' '}
            A household of four qualifies at 80% AMI with up to {money(example[3])}. The tables below
            give every level, from the City of Seattle&rsquo;s limits effective {effective}.
          </p>
        ) : (
          <p>The tables below give Seattle&rsquo;s published income and rent limits.</p>
        )}

        <h2>How to read these limits</h2>
        <ul>
          <li>
            Find the AMI level of the apartment you want. Each building&rsquo;s page on this site
            lists its AMI levels.
          </li>
          <li>
            Your total household income before taxes must be at or below the limit for your
            household size.
          </li>
          <li>Rent for that apartment can be no higher than the maximum rent for its size.</li>
          <li>
            Which table applies depends on the building&rsquo;s program. Ask the property which
            one it uses.
          </li>
        </ul>

        {SCHEDULES.map((s) => {
          const inc = group(income.filter((r) => r.program === s.key), 'family_size')
          const rnt = group(rent.filter((r) => r.program === s.key), 'unit_size')
          const source = income.find((r) => r.program === s.key)?.source_url
          if (!inc.length) return null
          return (
            <section key={s.key}>
              <h2>{s.name}</h2>
              <p>{s.note}</p>
              <h3>Maximum household income per year</h3>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">AMI</th>
                      {SIZES.map((n) => (
                        <th scope="col" key={n}>
                          {n} {n === 1 ? 'person' : 'people'}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {inc.map(([ami, row]) => (
                      <tr key={ami}>
                        <th scope="row">{ami}%</th>
                        {SIZES.map((n) => (
                          <td key={n}>{money(row[n]?.max_income) || '—'}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {rnt.length > 0 && (
                <>
                  <h3>Maximum monthly rent</h3>
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th scope="col">AMI</th>
                          {UNIT_SIZES.map((u) => (
                            <th scope="col" key={u}>
                              {unitName(u)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rnt.map(([ami, row]) => (
                          <tr key={ami}>
                            <th scope="row">{ami}%</th>
                            {UNIT_SIZES.map((u) => (
                              <td key={u}>{money(row[u]?.max_rent) || '—'}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
              {source && (
                <p className="text-13">
                  Source:{' '}
                  <a className="link" href={source} target="_blank" rel="noopener noreferrer">
                    City of Seattle Office of Housing
                  </a>
                  .
                </p>
              )}
            </section>
          )
        })}

        <h2>Common questions</h2>
        {faq.map(({ q, a }) => (
          <div key={q}>
            <h3>{q}</h3>
            <p>{a}</p>
          </div>
        ))}

        <h2>Find an apartment</h2>
        <p>
          Browse <Link className="link" href={cityPath('Seattle')}>affordable apartments in Seattle</Link>, or
          read <Link className="link" href="/guides/how-to-apply">how to apply</Link>. Limits are updated
          by the city each year; always confirm with the property and the{' '}
          <a className="link" href="https://www.seattle.gov/housing" target="_blank" rel="noopener noreferrer">
            Office of Housing
          </a>
          .
        </p>
      </div>
    </ContentPage>
  )
}
