import ContentPage, { SectionNumber as Num } from '@/components/ContentPage'
import { CONTACT_EMAIL, LEGAL_UPDATED, mailto } from '@/lib/contact'
import { pageMetadata } from '@/lib/site'

export const metadata = pageMetadata({
  title: 'Contact, corrections and removal',
  description:
    'Report wrong pricing or availability, ask for a listing or photo to be removed, or send feedback about Washington Affordable Housing Search.',
  path: '/contact',
})

function Mail({ subject, children }) {
  return (
    <a className="link" href={mailto(subject)}>
      {children || CONTACT_EMAIL}
    </a>
  )
}

export default function ContactPage() {
  return (
    <ContentPage
      current="/contact"
      title="Contact, corrections and removal"
      subtitle="Found something wrong, or manage a property listed here? Tell us and we will fix it."
      updated={LEGAL_UPDATED}
    >
      <div className="content-prose mt-8">
        <p>
          One address handles everything: <Mail />. There is no account, form or phone line, so
          email is the way to reach us.
        </p>

        <h2>
          <Num>1.</Num> Report wrong information
        </h2>
        <p>
          Pricing, availability, income limits and program details come from public sources and
          change often. If something is out of date or wrong, email{' '}
          <Mail subject="Correction">{CONTACT_EMAIL}</Mail> with the property name and address,
          what is wrong, and, if you can, a link to the correct information.
        </p>

        <h2>
          <Num>2.</Num> Property owners and managers
        </h2>
        <p>
          If you own or manage a property listed here, you can ask us to correct its details, link
          to a different page, stop showing its photos, or remove the listing altogether. Email{' '}
          <Mail subject="Property listing request">{CONTACT_EMAIL}</Mail> from an address at your
          company&rsquo;s domain, or include another way to confirm that you represent the
          property, and tell us what you would like changed.
        </p>
        <p>
          We aim to reply within 5 business days and to make a confirmed removal within 10
          business days.
        </p>

        <h2>
          <Num>3.</Num> Copyright
        </h2>
        <p>
          To report content you believe infringes your copyright, see the{' '}
          <a className="link" href="/copyright">
            copyright policy
          </a>
          .
        </p>

        <h2>
          <Num>4.</Num> Accessibility
        </h2>
        <p>
          If any part of the site is hard to use with your device or assistive technology, see the{' '}
          <a className="link" href="/accessibility">
            accessibility statement
          </a>{' '}
          or email <Mail subject="Accessibility">{CONTACT_EMAIL}</Mail>.
        </p>

        <h2>
          <Num>5.</Num> Feedback
        </h2>
        <p>
          Ideas, a city we are missing, or a search that did not find what you needed: all of it
          helps. Email <Mail subject="Feedback">{CONTACT_EMAIL}</Mail>.
        </p>

        <h2>
          <Num>6.</Num> What we cannot help with
        </h2>
        <p>
          We do not manage any property, take applications, hold waitlists or decide who
          qualifies. For those, contact the property directly, using the website or phone number
          on its page here.
        </p>
      </div>
    </ContentPage>
  )
}
