import { Plus, X } from 'lucide-react'
import { useState } from 'react'

import { FormError } from '@/components/form/form-error'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { FieldDescription, FieldLabel } from '@/components/ui/field'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ApiError } from '@/lib/api-client'

import { type Tag, useCreateTag, useTags } from '../api'
import {
  findTagByName,
  MAX_TAGS_PER_TRANSACTION,
  TAG_NAME_MAX_LENGTH,
  tagNameKey,
} from '../tag-name'
import { useMessages } from '@/i18n/language-context'

const TAG_NAME_TAKEN = 'TAG_NAME_TAKEN'

/** Search by name only: by default cmdk also matches an item's value, which is the tag's id. */
function matchTagName(_tagId: string, search: string, names: readonly string[] = []): number {
  const key = tagNameKey(search)
  return names.some((name) => tagNameKey(name).includes(key)) ? 1 : 0
}

interface TagPickerProps {
  /** Prefix of the ids the label and hint get. */
  id: string
  /** The chosen tags' ids. */
  value: readonly string[]
  onChange: (tagIds: string[]) => void
}

/**
 * Choose up to ten of the user's tags, or create one by typing its name. A self-contained
 * field: it loads the tags itself and only reports the chosen ids.
 */
export function TagPicker({ id, value, onChange }: TagPickerProps) {
  const { common, tags: text } = useMessages()
  const tags = useTags()
  const createTag = useCreateTag()
  const [isOpen, setIsOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [error, setError] = useState<string | null>(null)

  const allTags = tags.data ?? []
  const chosen = value.flatMap((tagId) => allTags.find((tag) => tag.id === tagId) ?? [])
  const available = allTags.filter((tag) => !value.includes(tag.id))
  const name = query.trim()
  const canCreate = name !== '' && findTagByName(allTags, name) === undefined
  const emptyMessage = tags.isError
    ? text.loadFailed
    : allTags.length === 0
      ? text.emptyHint
      : text.noMatches
  const isFull = value.length >= MAX_TAGS_PER_TRANSACTION

  const choose = (tag: Tag) => {
    onChange([...value, tag.id])
    setQuery('')
    setIsOpen(false)
  }

  const create = async () => {
    setError(null)
    try {
      choose(await createTag.mutateAsync(name))
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === TAG_NAME_TAKEN) {
        setError(text.taken)
      } else {
        setError(caught instanceof ApiError ? caught.message : common.errors.generic)
      }
    }
  }

  return (
    <div role="group" aria-labelledby={`${id}-label`} className="flex flex-col gap-2">
      <FieldLabel id={`${id}-label`}>{text.label}</FieldLabel>
      {chosen.length > 0 ? (
        <ul className="flex flex-wrap gap-1">
          {chosen.map((tag) => (
            <li key={tag.id}>
              <Badge variant="secondary" className="gap-1 pe-1 font-normal">
                {tag.name}
                <button
                  type="button"
                  className="rounded-full p-0.5 hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  aria-label={text.remove(tag.name)}
                  onClick={() => {
                    onChange(value.filter((tagId) => tagId !== tag.id))
                  }}
                >
                  <X className="size-3" aria-hidden />
                </button>
              </Badge>
            </li>
          ))}
        </ul>
      ) : null}
      <Popover
        open={isOpen}
        onOpenChange={(next) => {
          setIsOpen(next)
          if (!next) setQuery('')
          setError(null)
        }}
      >
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            className="w-full justify-start font-normal"
            disabled={isFull}
            aria-describedby={`${id}-hint`}
          >
            <Plus aria-hidden />
            {text.add}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
          <Command label={text.searchPlaceholder} filter={matchTagName}>
            <CommandInput
              placeholder={text.searchPlaceholder}
              value={query}
              onValueChange={setQuery}
              maxLength={TAG_NAME_MAX_LENGTH}
            />
            <CommandList>
              {canCreate ? null : <CommandEmpty>{emptyMessage}</CommandEmpty>}
              <CommandGroup>
                {available.map((tag) => (
                  <CommandItem
                    key={tag.id}
                    value={tag.id}
                    keywords={[tag.name]}
                    onSelect={() => {
                      choose(tag)
                    }}
                  >
                    {tag.name}
                  </CommandItem>
                ))}
              </CommandGroup>
              {canCreate ? (
                <CommandGroup forceMount>
                  <CommandItem
                    forceMount
                    value={`create ${name}`}
                    disabled={createTag.isPending}
                    onSelect={() => void create()}
                  >
                    <Plus aria-hidden />
                    {text.create(name)}
                  </CommandItem>
                </CommandGroup>
              ) : null}
            </CommandList>
          </Command>
          {error ? (
            <div className="p-2">
              <FormError message={error} />
            </div>
          ) : null}
        </PopoverContent>
      </Popover>
      <FieldDescription id={`${id}-hint`}>{text.limit(MAX_TAGS_PER_TRANSACTION)}</FieldDescription>
    </div>
  )
}
