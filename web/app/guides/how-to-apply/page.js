import Link from 'next/link'
import ContentPage from '@/components/ContentPage'
import { GUIDES } from '@/lib/guides'
import { JsonLd, breadcrumbs } from '@/lib/seo'
import { LEGAL_UPDATED } from '@/lib/contact'
import { pageMetadata } from '@/lib/site'

const GUIDE = GUIDES[1]

export const metadata = {
  ...pageMetadata({ title: GUIDE.short + ' for affordable housing', description: GUIDE.description, path: GUIDE.path }),
  alternates: { canonical: GUIDE.path },
}

const STEPS = [
  {
    name: 'Work out your household income',
    text: 'Add up the yearly income, before taxes, of everyone who will live with you: wages, benefits, child support and other regular income. Count everyone in the household, including children.',
  },
  {
    name: 'Find apartments you may qualify for',
    text: 'Search by city on this site and open each property. Its page shows the AMI levels it serves. Compare your income with the limit for your household size at that AMI level.',
  },
  {
    name: 'Contact the property',
    text: 'Call or email the leasing office. Ask whether income-restricted apartments are open now, which AMI levels and sizes they have, whether there is a waitlist, and what the application fee is.',
  },
  {
    name: 'Prepare your documents',
    text: 'Properties check income before you sign a lease. Have photo ID for adults, recent pay stubs, benefit letters, your most recent tax return, and recent bank statements ready.',
  },
  {
    name: 'Apply and complete income certification',
    text: "Fill out the property's application and its income certification form. The property confirms your income against the program's limits; this can take one to several weeks.",
  },
  {
    name: 'Recertify each year',
    text: 'Most programs check your income again every year. If your income rises above the limit later, many programs let you stay, sometimes at a different rent; ask the property about its rules.',
  },
]

const TERMS = [
  ['AMI (area median income)', 'The middle income for your area, by household size. Apartments are set aside for households at or below a percentage of it, such as 60% AMI.'],
  ['Income-restricted', 'An apartment whose rent is capped and that only households under an income limit can rent.'],
  ['LIHTC', 'The federal Low-Income Housing Tax Credit, the largest source of affordable rental housing. In Washington it is administered by the Washington State Housing Finance Commission. Apartments most often serve households at or below 60% AMI.'],
  ['MFTE', "Seattle's Multifamily Property Tax Exemption: owners get a property tax exemption for renting some apartments at capped rents."],
  ['MHA and Incentive Zoning', 'Seattle rules under which new buildings include affordable apartments, or in exchange for extra building space.'],
  ['Waitlist', 'Many fully affordable buildings keep a list of applicants and offer apartments in order as they open.'],
]

export default function HowToApplyPage() {
  return (
    <ContentPage
      current={GUIDE.path}
      title={GUIDE.title}
      subtitle="Six steps from finding an apartment to signing the lease."
      updated={LEGAL_UPDATED}
    >
      <JsonLd
        data={[
          {
            '@context': 'https://schema.org',
            '@type': 'HowTo',
            name: GUIDE.title,
            description: GUIDE.description,
            step: STEPS.map((s, i) => ({ '@type': 'HowToStep', position: i + 1, name: s.name, text: s.text })),
          },
          breadcrumbs([
            ['Guides', '/guides'],
            [GUIDE.short, GUIDE.path],
          ]),
        ]}
      />
      <div className="content-prose mt-8">
        <p>
          <strong>
            To rent an affordable apartment in Washington, your household income must be under the
            limit for the apartment&rsquo;s AMI level. You apply directly with each property, which
            checks your income before you sign a lease.
          </strong>{' '}
          This site helps you find the properties; it does not take applications.
        </p>

        <h2>Steps</h2>
        <ol className="steps">
          {STEPS.map((s, i) => (
            <li key={s.name}>
              <h3>
                {i + 1}. {s.name}
              </h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>

        <h2>Words you will see</h2>
        <dl className="facts">
          {TERMS.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>

        <h2>Questions to ask the property</h2>
        <ul>
          <li>Do you have income-restricted apartments open now, and at which AMI levels?</li>
          <li>Is there a waitlist, and how long is it?</li>
          <li>What is the application fee and the deposit?</li>
          <li>Which documents do you need to verify income?</li>
          <li>Do you accept housing vouchers, such as Section 8?</li>
        </ul>

        <h2>Get help</h2>
        <p>
          In Seattle, the{' '}
          <a className="link" href="https://www.seattle.gov/housing" target="_blank" rel="noopener noreferrer">
            Office of Housing
          </a>{' '}
          explains the city&rsquo;s programs. Statewide, the{' '}
          <a className="link" href="https://www.wshfc.org/" target="_blank" rel="noopener noreferrer">
            Washington State Housing Finance Commission
          </a>{' '}
          oversees tax-credit housing, and your local housing authority runs voucher programs.
        </p>
        <p>
          Next: <Link className="link" href="/cities">find apartments by city</Link> or check{' '}
          <Link className="link" href="/guides/seattle-income-limits">Seattle income limits</Link>.
        </p>
      </div>
    </ContentPage>
  )
}
