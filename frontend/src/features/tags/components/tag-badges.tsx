import { Badge } from '@/components/ui/badge'

interface TagBadgesProps {
  tags: readonly { id: string; name: string }[]
}

/** A transaction's tags as small neutral badges; renders nothing without tags. */
export function TagBadges({ tags }: TagBadgesProps) {
  if (tags.length === 0) return null
  return (
    <ul className="mt-1 flex flex-wrap gap-1">
      {tags.map((tag) => (
        <li key={tag.id}>
          <Badge variant="outline" className="font-normal text-muted-foreground">
            {tag.name}
          </Badge>
        </li>
      ))}
    </ul>
  )
}
