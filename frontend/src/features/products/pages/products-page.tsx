import { Tag } from 'lucide-react'
import { useState } from 'react'

import { FormError } from '@/components/form/form-error'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/features/auth/hooks/use-auth'
import { useMessages } from '@/i18n/language-context'

import { type Product, useFreshPrices, useProducts } from '../api'
import { AddProductForm } from '../components/add-product-form'
import { DeleteProductDialog } from '../components/delete-product-dialog'
import { ProductCard } from '../components/product-card'
import { SHOP_LIST } from '../shops'

const LOADING_CARD_COUNT = 2

export function ProductsPage() {
  const { user } = useAuth()
  // The page sits behind RequireAuth, so a user is always known here.
  if (!user) return null
  return <ProductsView timeZone={user.timezone} />
}

function ProductsView({ timeZone }: { timeZone: string }) {
  const { products: text } = useMessages()
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{text.title}</h1>
        <p className="text-muted-foreground">{text.description}</p>
      </div>
      <AddProductForm />
      <p className="text-sm text-muted-foreground">{text.supported(SHOP_LIST)}</p>
      <ProductListSection timeZone={timeZone} />
    </div>
  )
}

function ProductListSection({ timeZone }: { timeZone: string }) {
  const { common, products: text } = useMessages()
  const products = useProducts()
  const freshPrices = useFreshPrices((products.data?.length ?? 0) > 0)
  const [deleting, setDeleting] = useState<Product | null>(null)

  if (products.isError) {
    return (
      <div className="flex flex-col items-start gap-3">
        <FormError message={text.loadFailed} />
        <Button
          variant="outline"
          onClick={() => {
            void products.refetch()
          }}
        >
          {common.tryAgain}
        </Button>
      </div>
    )
  }
  if (products.isPending) {
    return (
      <div className="grid gap-3 md:grid-cols-2" aria-busy="true" aria-label={text.loading}>
        {Array.from({ length: LOADING_CARD_COUNT }, (_, index) => (
          <Skeleton key={index} className="h-40" />
        ))}
      </div>
    )
  }
  if (products.data.length === 0) return <EmptyState />
  return (
    <div className="flex flex-col gap-3">
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {freshPrices.isFetching ? text.refreshing : null}
        {freshPrices.isError && !freshPrices.isFetching ? text.refreshFailed : null}
      </p>
      <ul className="grid gap-3 md:grid-cols-2" aria-label={text.listLabel}>
        {products.data.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            timeZone={timeZone}
            onDelete={setDeleting}
          />
        ))}
      </ul>
      {deleting ? (
        <DeleteProductDialog
          key={deleting.id}
          product={deleting}
          onOpenChange={(open) => {
            if (!open) setDeleting(null)
          }}
        />
      ) : null}
    </div>
  )
}

function EmptyState() {
  const { empty } = useMessages().products
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Tag aria-hidden />
        </EmptyMedia>
        <EmptyTitle>{empty.title}</EmptyTitle>
        <EmptyDescription>{empty.description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}
