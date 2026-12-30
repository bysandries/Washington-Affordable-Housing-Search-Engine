'use client'

import { useState } from 'react'
import { trackEvent } from '@/lib/analytics'

/**
 * One anonymous question at the end of a page. Sends only the page kind and
 * the answer (no page address, nothing typed), like every other event.
 */
export default function PageFeedback({ kind }) {
  const [answered, setAnswered] = useState(null)
  if (answered) {
    return (
      <p className="text-13 text-muted" role="status">
        Thanks.{' '}
        {answered === 'no' && (
          <>
            Tell us what was missing at <a className="link" href="/contact">the contact page</a>.
          </>
        )}
      </p>
    )
  }
  const answer = (value) => {
    trackEvent('page_feedback', { kind, answer: value })
    setAnswered(value)
  }
  return (
    <div className="btn-row items-center">
      <span className="text-13 text-muted">Did this page help you?</span>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => answer('yes')}>
        Yes
      </button>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => answer('no')}>
        No
      </button>
    </div>
  )
}
