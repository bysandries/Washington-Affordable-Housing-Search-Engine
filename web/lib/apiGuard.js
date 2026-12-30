import { NextResponse } from 'next/server'

/**
 * Guards shared by the public API routes. The data is public and read-only,
 * so the threats are abuse and cost, not data theft: oversized inputs that
 * make one request expensive, and floods of requests that run up function
 * time. Neither can change or delete anything (the database is a read-only
 * copy bundled with each deploy).
 */

// Caps on what a visitor can send. Real use sits far below each one.
export const LIMITS = {
  text: 100, // a city, county, neighborhood, program or bedroom value
  search: 200, // the search box
  ids: 500, // saved favorites sent at once
  page: 1000,
  maxRent: 100000,
}

/** A query value trimmed and cut to `max` characters ('' when absent). */
export function textParam(searchParams, name, max = LIMITS.text) {
  const value = searchParams.get(name)
  return value ? value.trim().slice(0, max) : ''
}

/** A whole number clamped to [min, max], or `fallback` when not a number. */
export function intParam(searchParams, name, { min, max, fallback }) {
  const n = Math.floor(Number(searchParams.get(name)))
  if (!Number.isFinite(n)) return fallback
  return Math.min(Math.max(n, min), max)
}

// Every deploy ships a fresh database, and Vercel's CDN cache belongs to one
// deploy, so a cached answer can never outlive the data it came from. Caching
// at the edge means repeat requests never reach (or bill) a function.
export const CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
}

export function json(body, init = {}) {
  return NextResponse.json(body, {
    ...init,
    headers: { ...CACHE_HEADERS, ...(init.headers || {}) },
  })
}

// A small per-instance rate limit. Each serverless instance keeps its own
// counts, so this is a backstop against one client hammering the API, not a
// global limit; Vercel's firewall rules are the global one.
const WINDOW_MS = 60_000
// Generous, because a library or campus network puts many people behind one
// address; a normal visit makes a handful of requests a minute.
const MAX_PER_WINDOW = 300
const MAX_TRACKED = 10_000
const hits = new Map()

function clientKey(request) {
  const forwarded = request.headers.get('x-forwarded-for')
  return (
    request.headers.get('x-real-ip') ||
    (forwarded ? forwarded.split(',')[0].trim() : '') ||
    'unknown'
  )
}

/** A 429 response when this client is over the limit, otherwise null. */
export function rateLimit(request) {
  const now = Date.now()
  const key = clientKey(request)
  let entry = hits.get(key)
  if (!entry || now - entry.start >= WINDOW_MS) {
    if (hits.size >= MAX_TRACKED) {
      for (const [k, v] of hits) if (now - v.start >= WINDOW_MS) hits.delete(k)
      if (hits.size >= MAX_TRACKED) hits.clear()
    }
    entry = { start: now, count: 0 }
    hits.set(key, entry)
  }
  entry.count += 1
  if (entry.count <= MAX_PER_WINDOW) return null
  const retry = Math.ceil((entry.start + WINDOW_MS - now) / 1000)
  return NextResponse.json(
    { error: 'Too many requests. Please wait a minute and try again.' },
    { status: 429, headers: { 'Retry-After': String(retry), 'Cache-Control': 'no-store' } }
  )
}
