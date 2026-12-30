import ContentPage, { SectionNumber as Num } from '@/components/ContentPage'
import { CONTACT_EMAIL, LEGAL_UPDATED, mailto } from '@/lib/contact'
import { pageMetadata } from '@/lib/site'

export const metadata = pageMetadata({
  title: 'Terms',
  description:
    'The terms for using Washington Affordable Housing Search, an independent educational and research project.',
  path: '/terms',
})

export default function TermsPage() {
  return (
    <ContentPage
      current="/terms"
      title="Terms of Service"
      subtitle="This site is for education and research only. Verify every detail directly with the property."
      updated={LEGAL_UPDATED}
    >
      <div className="content-prose mt-8">
        <p>
          By accessing or using this website, you agree to be bound by these Terms of Service. If you disagree with any part of the terms, you may not access the website.
        </p>

        <h2>
          <Num>1.</Num> Educational and Research Use
        </h2>
        <p>
          This website and its associated search-engine indexing tools are provided <strong>strictly for educational and research purposes</strong>. The information provided is for general informational purposes only and does not constitute housing, legal, or financial advice.
        </p>

        <h2>
          <Num>2.</Num> Disclaimer of Warranties
        </h2>
        <p>
          The materials on this website are provided on an ‘as is’ basis. We make no warranties, expressed or implied, and hereby disclaim and negate all other warranties including, without limitation, implied warranties or conditions of merchantability, fitness for a particular purpose, or non-infringement of intellectual property or other violation of rights.
        </p>
        <p>
          Further, we do not warrant or make any representations concerning the accuracy, likely results, or reliability of the use of the materials on this website or otherwise relating to such materials or on any sites linked to this site.{' '}
          <strong>Property pricing, availability, and income limits (AMI) change frequently and without notice. You must verify all information directly with the respective property management companies.</strong>
        </p>

        <h2>
          <Num>3.</Num> Limitations of Liability
        </h2>
        <p>
          In no event shall the creators of this educational project or its suppliers be liable for any damages (including, without limitation, damages for loss of data or profit, or due to business interruption) arising out of the use or inability to use the materials on this website, even if we have been notified orally or in writing of the possibility of such damage.
        </p>

        <h2>
          <Num>4.</Num> Revisions and Errata
        </h2>
        <p>
          The materials appearing on this website could include technical, typographical, or photographic errors. We do not warrant that any of the materials on the website are accurate, complete, or current. We may make changes to the materials contained on the website at any time without notice.
        </p>

        <h2>
          <Num>5.</Num> Links
        </h2>
        <p>
          We have not reviewed all of the sites linked to this website and are not responsible for the contents of any such linked site. The inclusion of any link does not imply endorsement by us of the site. Use of any such linked website is at the user’s own risk.
        </p>

        <h2>
          <Num>6.</Num> Acceptable Use
        </h2>
        <p>You agree not to:</p>
        <ul>
          <li>attempt to gain unauthorized access to the website, its servers or its data, or probe, scan or test it for vulnerabilities without written permission;</li>
          <li>interfere with the website’s operation, including by sending excessive automated requests, attempting to bypass rate limits, or overloading its API;</li>
          <li>copy or republish the website’s data in bulk, or present it as an official or verified source; or</li>
          <li>use the website to harass, discriminate against, or mislead any person.</li>
        </ul>
        <p>
          We may block traffic that appears automated or abusive. If you have found a security issue, please report it privately to{' '}
          <a className="link" href={mailto('Security report')}>{CONTACT_EMAIL}</a> instead of testing it further.
        </p>

        <h2>
          <Num>7.</Num> No Housing Services
        </h2>
        <p>
          This website does not own, manage, lease or advertise any property, take applications, keep waitlists, or decide eligibility. Listings describe what each property and the public sources report. Eligibility, rents and availability are determined only by the property and the program that governs it.
        </p>

        <h2>
          <Num>8.</Num> Corrections and Removal
        </h2>
        <p>
          Property owners and managers can ask us to correct or remove a listing or its photos at any time. See the{' '}
          <a className="link" href="/contact">contact page</a> and the{' '}
          <a className="link" href="/copyright">copyright policy</a>.
        </p>

        <h2>
          <Num>9.</Num> Governing Law
        </h2>
        <p>
          These terms are governed by the laws of the State of Washington, United States, without regard to its conflict-of-law rules.
        </p>

        <h2>
          <Num>10.</Num> Changes and Contact
        </h2>
        <p>
          We may update these terms; the date at the top shows the latest revision, and continued use after a change means you accept it. Questions:{' '}
          <a className="link" href={mailto('Terms')}>{CONTACT_EMAIL}</a>.
        </p>
      </div>
    </ContentPage>
  )
}
