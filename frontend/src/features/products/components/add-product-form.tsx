import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

import { TextField } from '@/components/form/text-field'
import { Button } from '@/components/ui/button'
import { toServerFormErrors } from '@/features/auth/form-errors'
import { localized } from '@/i18n/current'
import { useMessages } from '@/i18n/language-context'
import { ApiError } from '@/lib/api-client'

import { useAddProduct } from '../api'
import { SHOP_LIST } from '../shops'

const addProductSchema = z.object({
  url: z
    .string()
    .trim()
    .min(
      1,
      localized((m) => m.products.form.required),
    ),
})

type AddProductValues = z.infer<typeof addProductSchema>

export function AddProductForm() {
  const { products } = useMessages()
  const text = products.form
  const addProduct = useAddProduct()
  const form = useForm<AddProductValues>({
    resolver: zodResolver(addProductSchema),
    defaultValues: { url: '' },
  })

  const errorMessage = (error: unknown): string | null => {
    const byCode: Record<string, string> = {
      PRODUCT_LINK_UNSUPPORTED: text.errors.unsupported(SHOP_LIST),
      PRODUCT_UNREADABLE: text.errors.unreadable,
      PRODUCT_ALREADY_TRACKED: text.errors.alreadyTracked,
      TOO_MANY_PRODUCTS: text.errors.tooMany,
    }
    const known = error instanceof ApiError ? byCode[error.code] : undefined
    return known ?? toServerFormErrors(error, []).form
  }

  const onSubmit = async ({ url }: AddProductValues) => {
    try {
      await addProduct.mutateAsync(url)
    } catch (error) {
      form.setError('url', { message: errorMessage(error) ?? undefined })
      return
    }
    form.reset()
    toast.success(products.addedToast)
  }

  return (
    <form
      noValidate
      className="flex flex-col items-start gap-3"
      onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
    >
      <TextField
        control={form.control}
        name="url"
        label={text.label}
        description={text.hint}
        autoComplete="off"
      />
      <Button type="submit" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting ? text.adding : text.submit}
      </Button>
    </form>
  )
}
