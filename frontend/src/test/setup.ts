import '@testing-library/jest-dom/vitest'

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
