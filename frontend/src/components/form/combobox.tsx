import { ChevronsUpDown } from 'lucide-react'
import { type Ref, useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

export interface ComboboxOption {
  value: string
  label: string
  /** Extra words the search should match, e.g. "new york" for "America/New_York". */
  keywords?: string[]
}

interface ComboboxProps {
  /** Id of the trigger, so a `<label htmlFor>` can name it. */
  id: string
  value: string
  onValueChange: (value: string) => void
  options: readonly ComboboxOption[]
  searchPlaceholder: string
  emptyMessage: string
  onBlur?: () => void
  isInvalid?: boolean
  describedBy?: string
  triggerRef?: Ref<HTMLButtonElement>
}

/** A searchable select (shadcn combobox: Popover + Command) that does not depend on a form library. */
export function Combobox({
  id,
  value,
  onValueChange,
  options,
  searchPlaceholder,
  emptyMessage,
  onBlur,
  isInvalid,
  describedBy,
  triggerRef,
}: ComboboxProps) {
  const [isOpen, setIsOpen] = useState(false)
  const selected = options.find((option) => option.value === value)

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button
          ref={triggerRef}
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={isOpen}
          aria-invalid={isInvalid}
          aria-describedby={describedBy}
          onBlur={onBlur}
          className="w-full justify-between font-normal"
        >
          <span className="truncate">{selected?.label ?? value}</span>
          <ChevronsUpDown className="opacity-50" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
        {/* cmdk labels its search input with `label`. */}
        <Command label={searchPlaceholder}>
          <CommandInput placeholder={searchPlaceholder} />
          <CommandList>
            <CommandEmpty>{emptyMessage}</CommandEmpty>
            <CommandGroup>
              {options.map((option) => (
                <CommandItem
                  key={option.value}
                  value={option.value}
                  keywords={[option.label, ...(option.keywords ?? [])]}
                  data-checked={option.value === value}
                  onSelect={() => {
                    onValueChange(option.value)
                    setIsOpen(false)
                  }}
                >
                  {option.label}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
