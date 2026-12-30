import { NextResponse } from 'next/server'
import {
  getProperties,
  getMapProperties,
  getNeighborhoods,
  getCities,
  getCounties,
  resolveAddressKeys,
} from '@/lib/db'
import { LIMITS, intParam, json, rateLimit, textParam } from '@/lib/apiGuard'

// Reads the SQLite file off disk, so this must run on Node, not Edge.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const LISTS = {
  map: getMapProperties,
  neighborhoods: getNeighborhoods,
  cities: getCities,
  counties: getCounties,
}

export async function GET(request) {
  const limited = rateLimit(request)
  if (limited) return limited

  const { searchParams } = new URL(request.url)
  const type = searchParams.get('type')

  if (type) {
    if (!Object.hasOwn(LISTS, type)) return json({ error: 'unknown type' }, { status: 400 })
    return json(await LISTS[type]())
  }

  // Present-but-empty must stay an empty array, not null: it means the visitor
  // has no favorites yet, which should match nothing.
  const rawIds = searchParams.get('ids')
  const ids = rawIds === null ? null : rawIds.split(',').filter(Boolean)
  if (ids && ids.length > LIMITS.ids) {
    return json({ error: 'too many ids' }, { status: 413 })
  }

  const result = await getProperties({
    search: textParam(searchParams, 'search', LIMITS.search),
    neighborhood: textParam(searchParams, 'neighborhood'),
    city: textParam(searchParams, 'city'),
    county: textParam(searchParams, 'county'),
    program: textParam(searchParams, 'program'),
    incentive: textParam(searchParams, 'incentive'),
    bedroom: textParam(searchParams, 'bedroom'),
    ids,
    maxRent: intParam(searchParams, 'maxRent', { min: 0, max: LIMITS.maxRent, fallback: 0 }),
    hasListings: searchParams.get('hasListings') === 'true',
    availableNow: searchParams.get('availableNow') === 'true',
    page: intParam(searchParams, 'page', { min: 1, max: LIMITS.page, fallback: 1 }),
    limit: 48,
  })

  return json(result)
}

const MAX_BODY_BYTES = 64 * 1024
const MAX_KEY_LENGTH = 300

/**
 * Resolve address keys from a shared link to current property ids. POST rather
 * than GET because a long saved list would otherwise overflow the query string.
 */
export async function POST(request) {
  const limited = rateLimit(request)
  if (limited) return limited

  const declared = Number(request.headers.get('content-length'))
  if (declared > MAX_BODY_BYTES) {
    return NextResponse.json({ error: 'request too large' }, { status: 413 })
  }
  let body
  try {
    const text = await request.text()
    if (text.length > MAX_BODY_BYTES) {
      return NextResponse.json({ error: 'request too large' }, { status: 413 })
    }
    body = JSON.parse(text)
  } catch {
    return NextResponse.json({ error: 'invalid JSON' }, { status: 400 })
  }
  const keys = Array.isArray(body?.keys)
    ? body.keys.filter((k) => typeof k === 'string' && k.length <= MAX_KEY_LENGTH)
    : []
  if (keys.length > LIMITS.ids) {
    return NextResponse.json({ error: 'too many keys' }, { status: 413 })
  }
  return NextResponse.json(await resolveAddressKeys(keys))
}
