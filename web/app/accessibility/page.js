import ContentPage, { SectionNumber as Num } from '@/components/ContentPage'
import { CONTACT_EMAIL, LEGAL_UPDATED, mailto } from '@/lib/contact'
import { pageMetadata } from '@/lib/site'

export const metadata = pageMetadata({
  title: 'Accessibility',
  description:
    'Our accessibility goals for Washington Affordable Housing Search, known limitations, and how to report a barrier.',
  path: '/accessibility',
})

export default function AccessibilityPage() {
  return (
    <ContentPage
      current="/accessibility"
      title="Accessibility statement"
      subtitle="Everyone looking for housing should be able to use this search."
      updated={LEGAL_UPDATED}
    >
      <div className="content-prose mt-8">
        <h2>
          <Num>1.</Num> Our goal
        </h2>
        <p>
          We aim to meet the Web Content Accessibility Guidelines (WCAG) 2.2 at level AA. The site
          is built to work with a keyboard alone, with screen readers, at 200% zoom and larger text
          sizes, on small screens, and in light and dark appearance.
        </p>

        <h2>
          <Num>2.</Num> What we have done
        </h2>
        <ul>
          <li>Every result is available as a text list, so the map is never required.</li>
          <li>Text and controls are designed to meet WCAG contrast ratios in both appearances.</li>
          <li>Touch targets are at least 44 by 44 points on touch screens.</li>
          <li>The layout reflows for narrow and short screens without horizontal scrolling.</li>
          <li>Motion follows your device&rsquo;s reduced-motion setting.</li>
        </ul>

        <h2>
          <Num>3.</Num> Known limitations
        </h2>
        <ul>
          <li>
            The interactive map is harder to use with a screen reader. Use the List view, which has
            the same places and filters.
          </li>
          <li>
            Listing photos come from property websites and usually have no detailed description.
          </li>
          <li>
            Linked property websites are run by others, and their accessibility is outside our
            control.
          </li>
        </ul>

        <h2>
          <Num>4.</Num> Report a barrier
        </h2>
        <p>
          If something is hard to use, email{' '}
          <a className="link" href={mailto('Accessibility')}>
            {CONTACT_EMAIL}
          </a>{' '}
          with the page, what you were trying to do, and the device or assistive technology you
          use. We aim to reply within 5 business days, and can send the information you need in
          another format in the meantime.
        </p>
      </div>
    </ContentPage>
  )
}
