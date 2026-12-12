import {
  Baby,
  Banknote,
  Book,
  Briefcase,
  Bus,
  Car,
  CircleEllipsis,
  Clapperboard,
  Cloud,
  Coffee,
  Dumbbell,
  Fuel,
  Gamepad2,
  Gift,
  GraduationCap,
  HeartPulse,
  House,
  type LucideIcon,
  Music,
  Pill,
  PawPrint,
  Phone,
  PiggyBank,
  Plane,
  Plug,
  Receipt,
  Repeat,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Tag,
  TrendingUp,
  Tv,
  Utensils,
  Wifi,
  Wrench,
} from 'lucide-react'
import { currentMessages } from '@/i18n/current'

/**
 * Icons people can pick, keyed by the name the API stores (kebab-case, as in lucide).
 * Includes every icon the backend's own categories use (`categories/defaults.py` and
 * `subscriptions/catalogue.py`).
 */
export const CATEGORY_ICONS: Readonly<Record<string, LucideIcon>> = {
  utensils: Utensils,
  'shopping-cart': ShoppingCart,
  coffee: Coffee,
  car: Car,
  bus: Bus,
  fuel: Fuel,
  plane: Plane,
  house: House,
  plug: Plug,
  wifi: Wifi,
  phone: Phone,
  repeat: Repeat,
  clapperboard: Clapperboard,
  tv: Tv,
  music: Music,
  'gamepad-2': Gamepad2,
  cloud: Cloud,
  sparkles: Sparkles,
  'heart-pulse': HeartPulse,
  pill: Pill,
  dumbbell: Dumbbell,
  'shopping-bag': ShoppingBag,
  shirt: Shirt,
  gift: Gift,
  'graduation-cap': GraduationCap,
  book: Book,
  baby: Baby,
  'paw-print': PawPrint,
  wrench: Wrench,
  receipt: Receipt,
  banknote: Banknote,
  briefcase: Briefcase,
  'trending-up': TrendingUp,
  'piggy-bank': PiggyBank,
  'circle-ellipsis': CircleEllipsis,
}

export const CATEGORY_ICON_NAMES = Object.keys(CATEGORY_ICONS)

/** Shown for an icon name this browser doesn't know (e.g. one set by a newer version). */
const FALLBACK_ICON = Tag

export function getCategoryIcon(name: string): LucideIcon {
  return CATEGORY_ICONS[name] ?? FALLBACK_ICON
}

/** "heart-pulse" → "Heart pulse" (in the interface language), for screen readers. */
export function getIconLabel(name: string): string {
  const labels: Readonly<Record<string, string>> = currentMessages().categories.icons
  const known = labels[name]
  if (known !== undefined) return known
  const words = name.replaceAll('-', ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** Colours people can pick (Tailwind 500 shades; the defaults use these too). Names key `messages.categories.colours`. */
export const CATEGORY_COLORS = [
  { value: '#ef4444', name: 'red' },
  { value: '#f97316', name: 'orange' },
  { value: '#eab308', name: 'yellow' },
  { value: '#22c55e', name: 'green' },
  { value: '#10b981', name: 'emerald' },
  { value: '#14b8a6', name: 'teal' },
  { value: '#0ea5e9', name: 'sky' },
  { value: '#3b82f6', name: 'blue' },
  { value: '#8b5cf6', name: 'violet' },
  { value: '#a855f7', name: 'purple' },
  { value: '#ec4899', name: 'pink' },
  { value: '#64748b', name: 'slate' },
] as const
