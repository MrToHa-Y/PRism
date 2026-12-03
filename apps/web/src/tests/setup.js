import "@testing-library/jest-dom/vitest"
import { cleanup } from "@testing-library/react"
import { afterEach, vi } from "vitest"
import { setAccessToken } from "@/api/client.js"

if (!window.matchMedia) {
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false
  })
}

if (!window.scrollTo || window.scrollTo.toString().includes("not implemented")) {
  window.scrollTo = () => {}
}

const NativeRequest = globalThis.Request

globalThis.Request = class TestRequest extends NativeRequest {
  constructor(input, init = {}) {
    const { signal: _signal, ...rest } = init ?? {}
    super(input, rest)
  }
}

Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? function scrollIntoView() {}

afterEach(() => {
  cleanup()
  setAccessToken(null)
  window.localStorage.clear()
  vi.unstubAllGlobals()
})
