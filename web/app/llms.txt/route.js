import { getLastIndexedAt } from '@/lib/db'
import { GUIDES } from '@/lib/guides'
import { getPlaces } from '@/lib/places'
import { absoluteUrl, cityPath, countyPath, formatDate } from '@/lib/seo'
import { SITE_DESCRIPTION, SITE_NAME } from '@/lib/site'

// A plain-text map of the site for AI assistants (llmstxt.org). Built at
// deploy time from the same data as the pages.
export const dynamic = 'force-static'

export async function GET() {
  const [{ cities, counties, total }, indexedAt] = await Promise.all([getPlaces(), getLastIndexedAt()])
  const top = [...cities.values()].sort((a, b) => b.properties - a.properties).slice(0, 40)
  const lines = [
    `# ${SITE_NAME}`,
    '',
    `> ${SITE_DESCRIPTION}`,
    '',
    `A free, independent search engine for income-restricted and affordable rental housing in Washington State. It covers ${total.toLocaleString('en-US')} apartment properties in ${cities.size} cities and ${counties.size} counties, combining public government datasets (City of Seattle Office of Housing, Washington State Housing Finance Commission tax-credit properties, HUD) with rents and availability from property websites.${indexedAt ? ` Data last indexed ${formatDate(indexedAt)}.` : ''} It does not take applications; renters contact each property directly.`,
    '',
    'Each property page lists its address, program (fully affordable, mixed-income or market-rate), income-restricted unit counts, AMI levels, listed rents and availability, and, for Seattle buildings, the maximum income and rent per unit size.',
    '',
    '## Guides',
    ...GUIDES.map((g) => `- [${g.title}](${absoluteUrl(g.path)}): ${g.description}`),
    '',
    '## Browse',
    `- [All cities and counties](${absoluteUrl('/cities')})`,
    ...top.map((c) => `- [Affordable apartments in ${c.name}, WA](${absoluteUrl(cityPath(c.name))}): ${c.properties} properties`),
    '',
    '## Counties',
    ...[...counties.values()]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((c) => `- [${c.name} County](${absoluteUrl(countyPath(c.name))}): ${c.properties} properties`),
    '',
    '## About',
    `- [How the data is collected](${absoluteUrl('/about')})`,
    `- [Corrections and contact](${absoluteUrl('/contact')})`,
    '',
  ]
  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
}
