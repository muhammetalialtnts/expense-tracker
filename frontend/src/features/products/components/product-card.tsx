import { Trash2 } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useMessages } from '@/i18n/language-context'
import { formatTimestamp } from '@/lib/dates'
import { formatMoney } from '@/lib/money'

import type { Product } from '../api'
import { shopName } from '../shops'

interface ProductCardProps {
  product: Product
  timeZone: string
  onDelete: (product: Product) => void
}

export function ProductCard({ product, timeZone, onDelete }: ProductCardProps) {
  const text = useMessages().products.card
  const money = (amountMinor: number) => formatMoney(amountMinor, product.currency)
  const checkedAt = formatTimestamp(product.checked_at, timeZone)

  return (
    <li
      aria-label={product.name}
      className="flex flex-col gap-3 rounded-xl border bg-card p-4 text-card-foreground"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="line-clamp-2 font-medium">
            <a
              href={product.url}
              target="_blank"
              rel="noreferrer"
              aria-label={text.open(product.name)}
              className="underline-offset-4 hover:underline"
            >
              {product.name}
            </a>
          </h2>
          <p className="text-xs text-muted-foreground">{shopName(product.shop)}</p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label={text.remove(product.name)}
          onClick={() => {
            onDelete(product)
          }}
        >
          <Trash2 aria-hidden />
        </Button>
      </div>

      <div>
        <p className="flex flex-wrap items-center gap-2 text-xl font-semibold tabular-nums">
          {money(product.price_minor)}
          {product.is_in_stock ? null : <Badge variant="outline">{text.outOfStock}</Badge>}
        </p>
        <PriceChange product={product} />
      </div>

      <div className="text-xs text-muted-foreground">
        <p className="tabular-nums">{text.lowest(money(product.lowest_price_minor))}</p>
        <p>{product.is_readable ? text.checked(checkedAt) : text.unreadable(checkedAt)}</p>
      </div>
    </li>
  )
}

function PriceChange({ product }: { product: Product }) {
  const text = useMessages().products.card
  const change = product.price_minor - product.added_price_minor
  if (change === 0) return <p className="text-sm text-muted-foreground">{text.same}</p>
  const amount = formatMoney(Math.abs(change), product.currency)
  return <p className="text-sm">{change < 0 ? text.cheaper(amount) : text.dearer(amount)}</p>
}
