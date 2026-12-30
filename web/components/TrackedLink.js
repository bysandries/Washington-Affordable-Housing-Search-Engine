'use client'

import { trackEvent } from '@/lib/analytics'

/** An outbound link that records an anonymous click event (no URL is sent). */
export default function TrackedLink({ event, props, children, ...rest }) {
  return (
    <a {...rest} onClick={() => trackEvent(event, props)}>
      {children}
    </a>
  )
}
