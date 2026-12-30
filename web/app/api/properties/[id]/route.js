import { getPropertyById } from '@/lib/db'
import { json, rateLimit } from '@/lib/apiGuard'

// Reads the SQLite file off disk, so this must run on Node, not Edge.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request, { params }) {
  const limited = rateLimit(request)
  if (limited) return limited

  const { id } = await params
  // Property ids are whole numbers (scraped buildings get negative ones);
  // anything else cannot match.
  if (!/^-?\d{1,16}$/.test(id)) return json({ error: 'Not found' }, { status: 404 })
  const property = await getPropertyById(id)
  if (!property) return json({ error: 'Not found' }, { status: 404 })
  return json(property)
}
