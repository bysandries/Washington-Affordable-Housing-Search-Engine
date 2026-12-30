import Link from 'next/link'
import ContentPage from '@/components/ContentPage'
import { GUIDES } from '@/lib/guides'
import { pageMetadata } from '@/lib/site'

export const metadata = {
  ...pageMetadata({
    title: 'Guides to affordable housing in Washington',
    description: 'Plain-language guides to income limits, AMI, MFTE, LIHTC and applying for affordable apartments in Washington State.',
    path: '/guides',
  }),
  alternates: { canonical: '/guides' },
}

export default function GuidesPage() {
  return (
    <ContentPage current="/guides" title="Guides" subtitle="Plain-language answers about affordable housing in Washington.">
      <div className="content-prose mt-8">
        <ul>
          {GUIDES.map((g) => (
            <li key={g.path}>
              <Link className="link" href={g.path}>
                {g.title}
              </Link>
              <br />
              <span className="text-13">{g.description}</span>
            </li>
          ))}
        </ul>
      </div>
    </ContentPage>
  )
}
