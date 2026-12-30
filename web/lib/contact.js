/** The one public contact address, used by every page that names it. */
export const CONTACT_EMAIL = 'contact@sandries.com'

/** A mailto: link with a prefilled subject line. */
export const mailto = (subject) =>
  `mailto:${CONTACT_EMAIL}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`

/** The date the legal pages were last revised (fixed: never "today"). */
export const LEGAL_UPDATED = { iso: '2026-12-30', label: 'December 30, 2026' }
