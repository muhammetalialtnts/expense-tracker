import { Button } from '@/components/ui/button'
import { useMessages } from '@/i18n/language-context'

import type { HouseholdDetail } from '../api'

interface PeopleSectionProps {
  household: HouseholdDetail
  onLeave: () => void
}

/** Everyone who is in the household, and those who have left (old expenses still name them). */
export function PeopleSection({ household, onLeave }: PeopleSectionProps) {
  const { people } = useMessages().households

  return (
    <section className="flex flex-col gap-3" aria-labelledby="people-title">
      <h2 id="people-title" className="text-lg font-semibold">
        {people.title}
      </h2>
      <ul className="flex flex-col divide-y rounded-lg border" aria-label={people.listLabel}>
        {household.members.map((member) => (
          <li key={member.id} className="flex items-center justify-between gap-3 p-3">
            <span className={member.is_active ? undefined : 'text-muted-foreground'}>
              {member.is_me ? people.you : member.display_name}
            </span>
            {member.is_active ? null : (
              <span className="text-sm text-muted-foreground">{people.hasLeft}</span>
            )}
          </li>
        ))}
      </ul>
      <div>
        <Button variant="outline" onClick={onLeave}>
          {people.leave}
        </Button>
      </div>
    </section>
  )
}
