import {
  Baby,
  Banknote,
  Book,
  Briefcase,
  Bus,
  Car,
  CircleEllipsis,
  Clapperboard,
  Coffee,
  Dumbbell,
  Fuel,
  Gift,
  GraduationCap,
  HeartPulse,
  House,
  type LucideIcon,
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
  Tag,
  TrendingUp,
  Utensils,
  Wifi,
  Wrench,
} from 'lucide-react'

/**
 * Icons people can pick, keyed by the name the API stores (kebab-case, as in lucide).
 * Includes every icon the backend's default categories use (`categories/defaults.py`).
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

/** "heart-pulse" → "Heart pulse", for screen readers. */
export function getIconLabel(name: string): string {
  const words = name.replaceAll('-', ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** Colours people can pick (Tailwind 500 shades; the defaults use these too). */
export const CATEGORY_COLORS = [
  { value: '#ef4444', label: 'Red' },
  { value: '#f97316', label: 'Orange' },
  { value: '#eab308', label: 'Yellow' },
  { value: '#22c55e', label: 'Green' },
  { value: '#10b981', label: 'Emerald' },
  { value: '#14b8a6', label: 'Teal' },
  { value: '#0ea5e9', label: 'Sky' },
  { value: '#3b82f6', label: 'Blue' },
  { value: '#8b5cf6', label: 'Violet' },
  { value: '#a855f7', label: 'Purple' },
  { value: '#ec4899', label: 'Pink' },
  { value: '#64748b', label: 'Slate' },
] as const
