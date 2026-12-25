import { useState } from 'react'
import { toast } from 'sonner'

import { FormError } from '@/components/form/form-error'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { toServerFormErrors } from '@/features/auth/form-errors'
import { useMessages } from '@/i18n/language-context'

import { type Product, useDeleteProduct } from '../api'

interface DeleteProductDialogProps {
  product: Product
  onOpenChange: (open: boolean) => void
}

export function DeleteProductDialog({ product, onOpenChange }: DeleteProductDialogProps) {
  const { common, products } = useMessages()
  const deleteProduct = useDeleteProduct()
  const [error, setError] = useState<string | null>(null)
  const isDeleting = deleteProduct.isPending

  const onDelete = async () => {
    setError(null)
    try {
      await deleteProduct.mutateAsync(product.id)
    } catch (caught) {
      setError(toServerFormErrors(caught, []).form)
      return
    }
    toast.success(products.deletedToast)
    onOpenChange(false)
  }

  return (
    <AlertDialog
      open
      onOpenChange={(next) => {
        if (!isDeleting) onOpenChange(next)
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{products.remove.title}</AlertDialogTitle>
          <AlertDialogDescription>
            {products.remove.description(product.name)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormError message={error ?? undefined} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>{common.cancel}</AlertDialogCancel>
          <Button variant="destructive" disabled={isDeleting} onClick={() => void onDelete()}>
            {isDeleting ? common.deleting : common.delete}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
