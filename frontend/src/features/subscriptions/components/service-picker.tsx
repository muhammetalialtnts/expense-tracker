import { Plus } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { useMessages } from '@/i18n/language-context'

import type { Catalogue, CatalogueService } from '../api'
import { localizedName } from '../subscription-form'

const TILE_CLASS = 'h-auto justify-start gap-3 px-3 py-2 text-start whitespace-normal'
const BADGE_CLASS =
  'flex size-8 shrink-0 items-center justify-center rounded-md text-sm font-semibold'

interface ServicePickerProps {
  catalogue: Catalogue
  onPick: (service: CatalogueService) => void
  onPickCustom: () => void
}

/** Services grouped by category. The coloured initials stand in for the brands' own logos. */
export function ServicePicker({ catalogue, onPick, onPickCustom }: ServicePickerProps) {
  const { pick } = useMessages().subscriptions
  const groups = catalogue.categories
    .map((category) => ({
      category,
      services: catalogue.services.filter((service) => service.category === category.key),
    }))
    .filter((group) => group.services.length > 0)

  return (
    <div className="flex flex-col gap-5">
      {groups.map(({ category, services }) => (
        <section key={category.key} aria-labelledby={`services-${category.key}`}>
          <h3
            id={`services-${category.key}`}
            className="mb-2 text-sm font-medium text-muted-foreground"
          >
            {localizedName(category.name)}
          </h3>
          <div className="grid grid-cols-1 gap-2 min-[26rem]:grid-cols-2">
            {services.map((service) => (
              <Button
                key={service.id}
                variant="outline"
                className={TILE_CLASS}
                onClick={() => {
                  onPick(service)
                }}
              >
                <span
                  aria-hidden
                  className={`${BADGE_CLASS} text-white`}
                  style={{ backgroundColor: service.color }}
                >
                  {service.name.charAt(0).toUpperCase()}
                </span>
                {service.name}
              </Button>
            ))}
          </div>
        </section>
      ))}
      <Button variant="outline" className={TILE_CLASS} onClick={onPickCustom}>
        <span aria-hidden className={`${BADGE_CLASS} bg-muted`}>
          <Plus />
        </span>
        <span>
          <span className="block">{pick.custom}</span>
          <span className="block text-sm font-normal text-muted-foreground">{pick.customHint}</span>
        </span>
      </Button>
    </div>
  )
}
