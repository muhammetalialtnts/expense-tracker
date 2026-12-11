import '@testing-library/jest-dom/vitest'

import { toast } from 'sonner'

import { setActiveLanguage } from '@/i18n/current'
import { DEFAULT_LANGUAGE, LANGUAGE_STORAGE_KEY } from '@/i18n/language'

// Sonner keeps toasts in a module-level store; without this a toast from one test shows up in the next.
afterEach(() => {
  toast.dismiss()
})

// The language lives in localStorage and a module variable; every test starts in English.
afterEach(() => {
  window.localStorage.removeItem(LANGUAGE_STORAGE_KEY)
  setActiveLanguage(DEFAULT_LANGUAGE)
})

// jsdom does not implement matchMedia; the sidebar's useIsMobile hook needs it.
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }),
})

// jsdom has no ResizeObserver; Radix tooltips and menus measure themselves with it.
class ResizeObserverStub {
  observe = () => undefined
  unobserve = () => undefined
  disconnect = () => undefined
}

Object.defineProperty(window, 'ResizeObserver', { writable: true, value: ResizeObserverStub })

// jsdom has no scrollIntoView; cmdk scrolls the highlighted option into view with it.
Element.prototype.scrollIntoView = () => undefined

// jsdom has no pointer capture; Radix Select calls these when it opens on pointer down.
Element.prototype.hasPointerCapture = () => false
Element.prototype.setPointerCapture = () => undefined
Element.prototype.releasePointerCapture = () => undefined
