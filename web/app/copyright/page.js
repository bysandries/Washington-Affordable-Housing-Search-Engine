import ContentPage, { SectionNumber as Num } from '@/components/ContentPage'
import { CONTACT_EMAIL, LEGAL_UPDATED, mailto } from '@/lib/contact'
import { pageMetadata } from '@/lib/site'

export const metadata = pageMetadata({
  title: 'Copyright policy',
  description:
    'How to report content on Washington Affordable Housing Search that you believe infringes your copyright, and how we respond.',
  path: '/copyright',
})

export default function CopyrightPage() {
  return (
    <ContentPage
      current="/copyright"
      title="Copyright policy"
      subtitle="We respect the rights of property owners and photographers, and remove content on request."
      updated={LEGAL_UPDATED}
    >
      <div className="content-prose mt-8">
        <h2>
          <Num>1.</Num> What appears on this site
        </h2>
        <p>
          Property facts such as names, addresses, rents, unit sizes and program details are
          gathered from public government datasets and public property web pages. Listing photos,
          where shown, are displayed from the property&rsquo;s own listing site, credited to it, and
          linked back to it. This site does not accept uploads or posts from visitors.
        </p>

        <h2>
          <Num>2.</Num> Reporting infringement
        </h2>
        <p>
          If you believe content on this site infringes a copyright you own or are authorized to
          act for, email{' '}
          <a className="link" href={mailto('Copyright notice')}>
            {CONTACT_EMAIL}
          </a>{' '}
          with:
        </p>
        <ul>
          <li>your name, address, phone number and email;</li>
          <li>a description of the copyrighted work;</li>
          <li>the address (URL) of the page here where the content appears, and what it is;</li>
          <li>
            a statement that you have a good-faith belief the use is not authorized by the owner,
            its agent or the law;
          </li>
          <li>
            a statement, under penalty of perjury, that the information in your notice is accurate
            and that you are the owner or authorized to act for the owner; and
          </li>
          <li>your physical or electronic signature.</li>
        </ul>
        <p>
          These are the elements of a notice under the U.S. Digital Millennium Copyright Act (17
          U.S.C. &sect; 512(c)(3)).
        </p>

        <h2>
          <Num>3.</Num> What happens next
        </h2>
        <p>
          On a complete notice, we remove or disable the content promptly, usually within 2
          business days. For listing photos, you do not
          need to send a formal notice: a request from the property&rsquo;s owner or manager
          through the{' '}
          <a className="link" href="/contact">
            contact page
          </a>{' '}
          is enough.
        </p>

        <h2>
          <Num>4.</Num> Counter-notices
        </h2>
        <p>
          If you believe content was removed by mistake, you may send a counter-notice to the same
          address with the elements listed in 17 U.S.C. &sect; 512(g)(3).
        </p>
      </div>
    </ContentPage>
  )
}
