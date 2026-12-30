import Link from 'next/link'
import { PROGRAM_LABELS } from '@/lib/theme'
import { money, propertyPath } from '@/lib/seo'

/** The crawlable list of properties on a city or county page. */
export default function PlaceList({ properties, showCity = false }) {
  return (
    <ul className="place-list">
      {properties.map((p) => {
        const details = [
          showCity ? p.city : p.neighborhood && p.neighborhood !== p.city ? p.neighborhood : null,
          PROGRAM_LABELS[p.program] || p.program,
          p.br_types,
          p.amis ? `${p.amis} AMI` : null,
        ].filter(Boolean)
        return (
          <li key={p.id}>
            <Link className="link" href={propertyPath(p)}>
              {p.building_name}
            </Link>
            {p.address && <span> · {p.address}</span>}
            <br />
            <span className="text-13">
              {details.join(' · ')}
              {money(p.min_rent) && <> · from <strong>{money(p.min_rent)}</strong>/mo</>}
              {p.available_now > 0 && <> · {p.available_now} available now</>}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
