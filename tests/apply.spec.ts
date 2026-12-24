// @vitest-environment jsdom
/**
 * apply() paints the background from the plugin's own settings transport
 * (fetch against /api/bg-wallpaper/settings) and registers the settings row
 * into the General section. Assert the surface contract: paint a loaded
 * section (wallpaper layer + scrim + data-dsh-bg + glass tokens), retract on
 * disable and on teardown, and the injection declaration. The transport fetch
 * is mocked; the painter runs on the real DOM.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Context, type Fiber } from '@deepseek-ai/cordis'
import { apply, inject } from '../src/client/index.ts'
import { BackgroundPainter, paintBackgroundKnob, paintPreviewSurface } from '../src/client/backdrop.ts'
import { settingsClient } from '../src/client/settings-client.ts'
import {
  BASE_GROUND_SURFACES, BASE_GROUND_SURFACES_DARK, GLASS_ANCHORS, PLATFORM_OVERLAY, PLATFORM_OVERLAY_DARK,
} from './glass-anchors.ts'
import type { BackgroundSettings } from '../src/settings.ts'

const SECTION: BackgroundSettings = {
  enabled: true,
  uploadId: 'up-abc',
  url: '',
  darkUploadId: '',
  darkSchemeUrl: '',
  opacity: 1,
  scrim: 0.25,
  panelOpacity: 0.15,
  blur: 16,
  wallpaperBlur: 0,
  fit: 'cover',
  offsetX: 0.5,
  offsetY: 0.5,
  timeline: true,
}

let section: BackgroundSettings = { ...SECTION }
let fiber: Fiber | undefined

/** Mock the transport fetch; the current `section` is what the host serves. */
function mockFetch(): void {
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (init?.method === 'POST') {
      section = JSON.parse(String(init.body)) as BackgroundSettings
    }
    if (url.endsWith('/api/bg-wallpaper/settings')) {
      return {
        ok: true,
        json: async () => ({ ok: true, value: { ...section } }),
      } as Response
    }
    return { ok: false, json: async () => ({ ok: false }) } as Response
  }))
}

/** Apply with slots/locale/sessions stubs (no renderer is mounted in jsdom). */
async function mount() {
  const ctx = new Context()
  ctx.provide('slots', { inject: () => () => {}, register: () => () => {} } as never)
  ctx.provide('locale', { register: () => () => {} } as never)
  ctx.provide('sessions', { binding: () => undefined } as never)
  const f = ctx.plugin({ apply })
  await f.await()
  fiber = f
  await vi.waitFor(() => {
    expect(settingsClient.getSnapshot().status).toBe('ready')
  })
}

/** The wallpaper layer currently attached to body (null when absent). */
function layer(): HTMLDivElement | null {
  return document.querySelector('.dsh-bg-layer') as HTMLDivElement | null
}

function scrim(): HTMLDivElement | null {
  return document.querySelector('.dsh-bg-scrim') as HTMLDivElement | null
}

/** One scheme's wallpaper element (the painter keeps both mounted). */
function layerImg(scheme: 'light' | 'dark'): HTMLImageElement | null {
  return document.querySelector(`.dsh-bg-layer img[data-scheme="${scheme}"]`) as HTMLImageElement | null
}

/**
 * The url the CURRENT scheme actually paints. Both layers stay mounted and the
 * swap is pure CSS (visibility keyed on `data-ds-dark-theme`), so a test must
 * ask which layer the stylesheet reveals rather than which one changed src.
 * jsdom applies the injected stylesheet, so getComputedStyle is authoritative
 * here — the same signal the browser uses.
 */
function paintedUrl(): string | null {
  for (const scheme of ['light', 'dark'] as const) {
    const el = layerImg(scheme)
    if (el === null) continue
    if (window.getComputedStyle(el).visibility !== 'hidden') return el.getAttribute('src')
  }
  return null
}

/** The single layer element the old single-image design exposed (kept as the
 *  "the wallpaper exists" probe used by the teardown assertions). */
function img(): HTMLImageElement | null {
  return document.querySelector('.dsh-bg-layer img') as HTMLImageElement | null
}

/**
 * Make jsdom report every wallpaper layer as DECODED.
 *
 * jsdom never loads an image, so `complete` is false and `naturalWidth` is 0.
 * The painter gates the dark pairing on real decode readiness (that gate is
 * what stops a black veil sitting over the light picture while a large dark
 * image is still arriving), so a test that wants the pairing must simulate the
 * state a browser reaches after the image has arrived.
 */
function simulateDecodedImages(): void {
  Object.defineProperty(HTMLImageElement.prototype, 'complete', {
    configurable: true,
    get(): boolean { return (this.getAttribute('src') ?? '') !== '' },
  })
  Object.defineProperty(HTMLImageElement.prototype, 'naturalWidth', {
    configurable: true,
    get(): number { return (this.getAttribute('src') ?? '') === '' ? 0 : 1920 },
  })
}

/** Pin the readiness attribute the way a completed decode would. */
async function markDarkReady(): Promise<void> {
  await settingsClient.load()
  await vi.waitFor(() => {
    expect(document.body.getAttribute('data-dsh-bg-darkready')).toBe('on')
  })
}

afterEach(async () => {
  await fiber?.dispose()
  fiber = undefined
  document.body.removeAttribute('data-dsh-bg')
  document.body.removeAttribute('data-dsh-bg-darkready')
  document.body.removeAttribute('data-dsh-bg-darkfailed')
  delete (HTMLImageElement.prototype as unknown as { complete?: unknown }).complete
  delete (HTMLImageElement.prototype as unknown as { naturalWidth?: unknown }).naturalWidth
  delete (HTMLImageElement.prototype as unknown as { decode?: unknown }).decode
  delete document.body.dataset.dsDarkTheme
  document.body.style.cssText = ''
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  section = { ...SECTION }
  ;(settingsClient as unknown as { snapshot: unknown }).snapshot = { status: 'loading' }
})

describe('deepseek-harness-background apply', () => {
  it('declares the framework service injections (slots, locale, sessions)', () => {
    expect(inject).toEqual(['slots', 'locale', 'sessions'])
  })

  it('paints a background layer + scrim with the resolved image and active attribute', async () => {
    mockFetch()
    await mount()
    expect(layer()).not.toBeNull()
    expect(scrim()).not.toBeNull()
    expect(img()?.src).toContain('/api/bg-wallpaper/image/up-abc')
    expect(document.body.getAttribute('data-dsh-bg')).toBe('on')
    // Glass surface token applied (panel not fully opaque).
    expect(document.body.style.getPropertyValue('--dsw-specific-input-major')).toContain('rgba(')
    // Owned CSS variables present.
    expect(document.body.style.getPropertyValue('--bg-scrim')).toBe('0.25')
    expect(document.body.style.getPropertyValue('--bg-glass-blur')).toBe('16px')
    // The image opacity knob is written so the wallpaper fades with the slider.
    expect(document.body.style.getPropertyValue('--bg-opacity')).toBe('1')
    // Framing defaults to centered on both axes.
    expect(document.body.style.getPropertyValue('--bg-offset-x')).toBe('0.5')
    expect(document.body.style.getPropertyValue('--bg-offset-y')).toBe('0.5')
  })

  it('writes and hot-updates the framing offsets', async () => {
    mockFetch()
    await mount()
    // The pan hot path writes one variable, no full apply.
    paintBackgroundKnob('offsetX', 0.25)
    paintBackgroundKnob('offsetY', 0.8)
    expect(document.body.style.getPropertyValue('--bg-offset-x')).toBe('0.25')
    expect(document.body.style.getPropertyValue('--bg-offset-y')).toBe('0.8')
    // The injected sheet maps them onto object-position.
    const cssTag = document.querySelector('style[data-plugin-css="deepseek-harness-background/styles"]')
    expect(cssTag?.textContent).toContain('object-position: calc(var(--bg-offset-x')
  })

  it('writes the image opacity knob onto body', async () => {
    section = { ...SECTION, opacity: 0.4 }
    mockFetch()
    await mount()
    expect(document.body.style.getPropertyValue('--bg-opacity')).toBe('0.4')
  })

  it('uses a white scrim in the light theme and a black one in the dark theme', async () => {
    mockFetch()
    await mount()
    const scrimStyle = document.querySelector('.dsh-bg-scrim') as HTMLElement | null
    expect(scrimStyle).not.toBeNull()
    // The scrim element itself carries no inline background; the theme split
    // lives in the injected stylesheet (white veil in light, black in dark).
    const cssTag = document.querySelector('style[data-plugin-css="deepseek-harness-background/styles"]')
    const cssText = cssTag?.textContent ?? ''
    expect(cssText).toContain('rgba(255, 255, 255, var(--bg-scrim')
    // The black veil is gated on the SAME condition as the dark art, so the two
    // can never disagree — that shared predicate is the whole fix for "the
    // light photo just went darker".
    expect(cssText).toContain('body[data-ds-dark-theme][data-dsh-bg-darkready] .dsh-bg-scrim')
    expect(cssText).toContain('rgba(0, 0, 0, var(--bg-scrim')
  })

  it('keeps both wallpaper surfaces out of the desktop window-drag composition', async () => {
    mockFetch()
    await mount()
    // Copied from the shell (ui-web base.css): the shell marks a chrome row
    // `data-window-drag` and subtracts every other body-level box with
    // `html[data-platform='darwin'] body > :not(#root) { -webkit-app-region:
    // no-drag; }`. App-region boxes compose by geometry in DOM order and the
    // LAST box containing a point decides, so a body-level layer that follows
    // #root would swallow the whole window's drag surface (traffic-light strip,
    // conversation header, dock strip) — and on Windows the caption strip that
    // owns drag and double-click maximize.
    expect(layer()?.parentElement).toBe(document.body)
    expect(scrim()?.parentElement).toBe(document.body)
    // Opting out means `initial`, NOT `none`. Chromium maps the `none` keyword
    // onto `no-drag`, so a `none` layer stays collected and still punches its
    // hole: the Windows 0.2.0-rc.2 build returned "no-drag" for it through
    // getComputedStyle and the window became undraggable (double-click maximize
    // included) until `initial` replaced it. `!important` is required because
    // the shell selector carries #root's id specificity (1,2,2) against a
    // class-level declaration.
    const cssText = document.querySelector('style[data-plugin-css="deepseek-harness-background/styles"]')?.textContent ?? ''
    const optOuts = [...cssText.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .map(match => ({ selector: match[1] ?? '', body: match[2] ?? '' }))
      .filter(entry => /-webkit-app-region:\s*initial\s*!important/.test(entry.body))
    for (const name of ['.dsh-bg-layer', '.dsh-bg-scrim']) {
      expect(optOuts.some(entry => entry.selector.includes(name)), name).toBe(true)
    }
  })

  it('warms the decoder for both layers so the next flip paints from a cached frame', async () => {
    section = { ...SECTION, uploadId: '', url: 'https://example.com/light.jpg', darkSchemeUrl: 'https://example.com/dark.jpg' }
    const decoded: string[] = []
    // jsdom has no HTMLImageElement.decode; recording the calls is the only
    // observable side of the warm-up.
    Object.defineProperty(HTMLImageElement.prototype, 'decode', {
      configurable: true,
      value: function decode(this: HTMLImageElement) {
        decoded.push(this.getAttribute('src') ?? '')
        return Promise.resolve()
      },
    })
    mockFetch()
    await mount()
    // In the light scheme the dark (hidden) layer is warmed; warming both is
    // harmless and covers editing the light slot from dark mode (below).
    expect(decoded).toContain('https://example.com/dark.jpg')
    expect(decoded).toContain('https://example.com/light.jpg')
  })

  it('warms a light layer replaced while the app is in dark mode', async () => {
    // Light art has no lightready gate (the light pairing is the CSS default),
    // so replacing light art from dark mode must pre-decode the hidden light
    // <img> up front — otherwise the flip back to light decodes on demand.
    document.body.dataset.dsDarkTheme = ''
    section = { ...SECTION, uploadId: '', url: 'https://example.com/light1.jpg', darkSchemeUrl: 'https://example.com/dark.jpg' }
    simulateDecodedImages()
    const decoded: string[] = []
    Object.defineProperty(HTMLImageElement.prototype, 'decode', {
      configurable: true,
      value: function decode(this: HTMLImageElement) {
        decoded.push(this.getAttribute('src') ?? '')
        return Promise.resolve()
      },
    })
    mockFetch()
    await mount()
    expect(decoded).toContain('https://example.com/dark.jpg')

    decoded.length = 0
    section = { ...section, url: 'https://example.com/light2.jpg' }
    await settingsClient.load()
    expect(layerImg('light')?.getAttribute('src')).toBe('https://example.com/light2.jpg')
    expect(decoded).toContain('https://example.com/light2.jpg')
  })

  it('keeps the LIGHT pairing while the dark art is still arriving', async () => {
    // The reported bug: flipping the theme before the dark image had finished
    // decoding showed a black veil over the light picture, which read as "the
    // light photo just got darker" and only later became a real swap. The
    // readiness gate must hold the whole light pairing until the dark frame is
    // actually there.
    section = { ...SECTION, uploadId: '', url: 'https://example.com/light.jpg', darkSchemeUrl: 'https://example.com/dark.jpg' }
    mockFetch()
    await mount()
    // No simulated decode: jsdom reports complete=false/naturalWidth=0, which is
    // exactly the "still downloading" state a real browser is in for a big PNG.
    expect(document.body.getAttribute('data-dsh-bg-darkready')).toBeNull()
    document.body.dataset.dsDarkTheme = ''
    // Still the light art under the white veil — no half-swapped state.
    expect(paintedUrl()).toBe('https://example.com/light.jpg')
    expect(document.body.getAttribute('data-dsh-bg-darkready')).toBeNull()

    // Once the frame lands, the pairing flips — still with no src change.
    simulateDecodedImages()
    await markDarkReady()
    expect(paintedUrl()).toBe('https://example.com/dark.jpg')
  })

  it('falls back to light art under the dark black veil when the dark source fails to load', async () => {
    section = { ...SECTION, uploadId: '', url: 'https://example.com/light.jpg', darkSchemeUrl: 'https://example.com/dark.jpg' }
    mockFetch()
    await mount()
    const scrimEl = scrim() as HTMLDivElement
    expect(document.body.getAttribute('data-dsh-bg-darkfailed')).toBeNull()

    // Still downloading in dark theme: the in-flight protection holds
    // light art under the white veil (author's intended slow-network gate).
    document.body.dataset.dsDarkTheme = ''
    expect(document.body.getAttribute('data-dsh-bg-darkready')).toBeNull()
    expect(paintedUrl()).toBe('https://example.com/light.jpg')
    expect(getComputedStyle(scrimEl).background).toContain('rgba(255, 255, 255')

    // The dark source fails outright: it will never decode, so holding the
    // white veil forever would put light-theme text contrast over dark UI ink.
    const darkEl = layerImg('dark') as HTMLImageElement
    darkEl.dispatchEvent(new Event('error'))
    expect(document.body.getAttribute('data-dsh-bg-darkready')).toBeNull()
    expect(document.body.getAttribute('data-dsh-bg-darkfailed')).toBe('on')
    expect(paintedUrl()).toBe('https://example.com/light.jpg')
    expect(getComputedStyle(scrimEl).background).toContain('rgba(0, 0, 0')

    // Light theme is unaffected by the dark failure; dark theme stays on the
    // black veil across subsequent flips.
    delete document.body.dataset.dsDarkTheme
    expect(getComputedStyle(scrimEl).background).toContain('rgba(255, 255, 255')
    document.body.dataset.dsDarkTheme = ''
    expect(getComputedStyle(scrimEl).background).toContain('rgba(0, 0, 0')
  })

  it('clears the dark-failure fallback when the dark source is replaced', async () => {
    section = { ...SECTION, uploadId: '', url: 'https://example.com/light.jpg', darkSchemeUrl: 'https://example.com/broken.jpg' }
    mockFetch()
    await mount()
    layerImg('dark')?.dispatchEvent(new Event('error'))
    document.body.dataset.dsDarkTheme = ''
    expect(document.body.getAttribute('data-dsh-bg-darkfailed')).toBe('on')

    // Swapping in a new dark url leaves the failed state immediately and
    // returns to normal readiness-gated loading.
    section = { ...SECTION, uploadId: '', url: 'https://example.com/light.jpg', darkSchemeUrl: 'https://example.com/fixed.jpg' }
    await settingsClient.load()
    await vi.waitFor(() => {
      expect(layerImg('dark')?.getAttribute('src')).toBe('https://example.com/fixed.jpg')
    })
    expect(document.body.getAttribute('data-dsh-bg-darkfailed')).toBeNull()
    expect(document.body.getAttribute('data-dsh-bg-darkready')).toBeNull()

    simulateDecodedImages()
    await markDarkReady()
    expect(document.body.getAttribute('data-dsh-bg-darkready')).toBe('on')
    expect(paintedUrl()).toBe('https://example.com/fixed.jpg')
    expect(getComputedStyle(scrim() as HTMLDivElement).background).toContain('rgba(0, 0, 0')
  })

  it('unlocks the dark pairing from the dark layer\'s own load event', async () => {
    // Belt to decode()'s braces: on an engine where decode() is unavailable or
    // was requested too early, the img's own `load` must still unlock the
    // dark pairing the moment the frame exists.
    section = { ...SECTION, uploadId: '', url: 'https://example.com/light.jpg', darkSchemeUrl: 'https://example.com/dark.jpg' }
    Object.defineProperty(HTMLImageElement.prototype, 'decode', {
      configurable: true, value: () => Promise.reject(new Error('too early')),
    })
    // No simulateDecodedImages(): the engine reports "not loaded yet", which is
    // the state in which decode() rejects too.
    mockFetch()
    await mount()
    expect(document.body.getAttribute('data-dsh-bg-darkready')).toBeNull()
    // The frame arrives: `load` fires on the real element.
    simulateDecodedImages()
    layerImg('dark')?.dispatchEvent(new Event('load'))
    expect(document.body.getAttribute('data-dsh-bg-darkready')).toBe('on')
    document.body.dataset.dsDarkTheme = ''
    expect(paintedUrl()).toBe('https://example.com/dark.jpg')
    delete (HTMLImageElement.prototype as unknown as { decode?: unknown }).decode
  })

  it('ignores stale decode completions from a superseded dark source', async () => {
    section = { ...SECTION, uploadId: '', url: 'https://example.com/light.jpg', darkSchemeUrl: 'https://example.com/dark.jpg' }
    // Deferred decode per url so we control the exact completion order of the
    // superseded dark1 frame and the current dark2 frame.
    const resolvers = new Map<string, Array<() => void>>()
    Object.defineProperty(HTMLImageElement.prototype, 'decode', {
      configurable: true,
      value: function decode(this: HTMLImageElement): Promise<void> {
        const src = this.getAttribute('src') ?? ''
        return new Promise<void>((resolve) => {
          resolvers.set(src, [...(resolvers.get(src) ?? []), resolve])
        })
      },
    })
    mockFetch()
    await mount()
    expect(document.body.getAttribute('data-dsh-bg-darkready')).toBeNull()

    // Swap to a new dark source BEFORE dark1 finishes decoding.
    section = { ...SECTION, uploadId: '', url: 'https://example.com/light2.jpg', darkSchemeUrl: 'https://example.com/dark2.jpg' }
    await settingsClient.load()
    expect(layerImg('dark')?.getAttribute('src')).toBe('https://example.com/dark2.jpg')
    expect(document.body.getAttribute('data-dsh-bg-darkready')).toBeNull()

    // dark1 finishes late (after the swap): it must NOT unlock dark2, which
    // is still undecoded — in dark theme the light2 pairing must hold.
    document.body.dataset.dsDarkTheme = ''
    for (const resolve of resolvers.get('https://example.com/dark.jpg') ?? []) resolve()
    await new Promise((r) => setTimeout(r, 0))
    expect(document.body.getAttribute('data-dsh-bg-darkready')).toBeNull()
    expect(paintedUrl()).toBe('https://example.com/light2.jpg')

    // dark2's own completion unlocks the gate and paints dark2's pixels.
    for (const resolve of resolvers.get('https://example.com/dark2.jpg') ?? []) resolve()
    await vi.waitFor(() => {
      expect(document.body.getAttribute('data-dsh-bg-darkready')).toBe('on')
    })
    expect(layerImg('dark')?.getAttribute('src')).toBe('https://example.com/dark2.jpg')
    expect(paintedUrl()).toBe('https://example.com/dark2.jpg')
  })

  it('still unlocks from a pending decode when a shared knob changes while it is in flight', async () => {
    section = { ...SECTION, uploadId: '', url: 'https://example.com/light.jpg', darkSchemeUrl: 'https://example.com/dark.jpg' }
    let resolveDark!: () => void
    Object.defineProperty(HTMLImageElement.prototype, 'decode', {
      configurable: true,
      value: function decode(this: HTMLImageElement): Promise<void> {
        if (this.getAttribute('src') === 'https://example.com/dark.jpg') {
          return new Promise<void>((resolve) => { resolveDark = resolve })
        }
        return new Promise<void>(() => {})
      },
    })
    mockFetch()
    await mount()
    expect(document.body.getAttribute('data-dsh-bg-darkready')).toBeNull()

    // Adjusting a shared knob before the dark frame lands replaces the
    // painter's settings object (setKnob); it must not orphan the in-flight
    // decode of the same dark url.
    paintBackgroundKnob('panelOpacity', 0.4)
    resolveDark()
    await vi.waitFor(() => {
      expect(document.body.getAttribute('data-dsh-bg-darkready')).toBe('on')
    })
    document.body.dataset.dsDarkTheme = ''
    expect(paintedUrl()).toBe('https://example.com/dark.jpg')
  })

  it('honours a custom uploadBase in the dark readiness gate (load event and decode)', async () => {
    const s: BackgroundSettings = {
      ...SECTION, uploadId: 'up-light', url: '', darkUploadId: 'up-dark', darkSchemeUrl: '',
    }
    // Path 1: unlocked from the dark layer's own load event.
    const p1 = new BackgroundPainter()
    try {
      p1.apply(s, '/custom-base')
      const dark1 = document.querySelector('img[data-scheme="dark"]') as HTMLImageElement
      expect(dark1.getAttribute('src')).toBe('/custom-base/image/up-dark')
      dark1.dispatchEvent(new Event('load'))
      expect(document.body.getAttribute('data-dsh-bg-darkready')).toBe('on')
    } finally {
      p1.dispose()
    }
    expect(document.body.getAttribute('data-dsh-bg-darkready')).toBeNull()

    // Path 2: unlocked from decode() resolving after an asynchronous load.
    const p2 = new BackgroundPainter()
    Object.defineProperty(HTMLImageElement.prototype, 'decode', {
      configurable: true, value: () => Promise.resolve(),
    })
    try {
      p2.apply(s, '/custom-base')
      await vi.waitFor(() => {
        expect(document.body.getAttribute('data-dsh-bg-darkready')).toBe('on')
      })
      expect(paintedUrl()).toBe('/custom-base/image/up-light')
      document.body.dataset.dsDarkTheme = ''
      expect(paintedUrl()).toBe('/custom-base/image/up-dark')
    } finally {
      p2.dispose()
    }
  })

  it('treats a single-image section as ready (same art in both schemes)', async () => {
    // No dark art of its own: both layers resolve to the light url, so the dark
    // pairing paints the identical picture and is safe to enable immediately.
    section = { ...SECTION, uploadId: '', url: 'https://example.com/only.jpg' }
    mockFetch()
    await mount()
    expect(document.body.getAttribute('data-dsh-bg-darkready')).toBe('on')
    document.body.dataset.dsDarkTheme = ''
    expect(paintedUrl()).toBe('https://example.com/only.jpg')
  })

  it('keeps the wallpaper swap out of the JS observer path', async () => {
    // A regression guard: the swap must be decidable by CSS alone. If a future
    // change re-introduces an observer-driven repaint of the art, the veil can
    // once again turn dark while the light picture is still on screen.
    section = { ...SECTION, uploadId: '', url: 'https://example.com/light.jpg', darkSchemeUrl: 'https://example.com/dark.jpg' }
    simulateDecodedImages()
    mockFetch()
    await mount()
    await markDarkReady()
    const before = layerImg('dark')?.getAttribute('src')
    // Flipping the attribute is the whole trigger.
    document.body.dataset.dsDarkTheme = ''
    expect(paintedUrl()).toBe('https://example.com/dark.jpg')
    // Nothing about the DOM changed underneath the flip.
    expect(layerImg('dark')?.getAttribute('src')).toBe(before)
  })

  it('repaints the glass tokens when the theme flips (observer)', async () => {
    mockFetch()
    await mount()
    const lightValue = document.body.style.getPropertyValue('--dsw-specific-input-major')
    expect(lightValue).not.toBe('')
    // Flip to dark: the observer should rewrite the surface token with the
    // dark-scheme alpha.
    document.body.dataset.dsDarkTheme = ''
    await vi.waitFor(() => {
      const darkValue = document.body.style.getPropertyValue('--dsw-specific-input-major')
      expect(darkValue).not.toBe('')
      expect(darkValue).not.toBe(lightValue)
    })
    // Flip back to light: the token returns to the light-scheme value.
    delete document.body.dataset.dsDarkTheme
    await vi.waitFor(() => {
      expect(document.body.style.getPropertyValue('--dsw-specific-input-major')).toBe(lightValue)
    })
  })

  it('restores the official opaque surfaces when panelOpacity is at maximum', async () => {
    mockFetch()
    await mount()
    expect(document.body.style.getPropertyValue('--dsw-specific-input-major')).toContain('rgba(')
    section = { ...SECTION, panelOpacity: 1 }
    await settingsClient.load()
    await vi.waitFor(() => {
      expect(document.body.style.getPropertyValue('--dsw-specific-input-major')).toBe('')
    })
    // Blur is disabled with the glass.
    expect(document.body.style.getPropertyValue('--bg-glass-blur')).toBe('0px')
  })

  it('paints the dark art on a scheme flip, with no JS in the swap path', async () => {
    section = { ...SECTION, uploadId: '', url: 'https://example.com/light.jpg', darkSchemeUrl: 'https://example.com/dark.jpg' }
    simulateDecodedImages()
    mockFetch()
    await mount()
    await markDarkReady()
    // BOTH layers are already mounted with their art: nothing has to be
    // fetched, decoded or created when the theme flips.
    expect(layerImg('light')?.getAttribute('src')).toBe('https://example.com/light.jpg')
    expect(layerImg('dark')?.getAttribute('src')).toBe('https://example.com/dark.jpg')
    expect(paintedUrl()).toBe('https://example.com/light.jpg')

    // Dark scheme → the CSS gate reveals the dark layer in the same style pass
    // that re-tints the scrim. Asserted on computed visibility (what the
    // browser paints), NOT on a src mutation, because the swap must not depend
    // on any observer callback.
    document.body.dataset.dsDarkTheme = ''
    expect(paintedUrl()).toBe('https://example.com/dark.jpg')

    // Back to light → the light layer returns, still without touching src.
    delete document.body.dataset.dsDarkTheme
    expect(paintedUrl()).toBe('https://example.com/light.jpg')
  })

  it('swaps the veil and the art together (never a dark veil over light art)', async () => {
    section = { ...SECTION, uploadId: '', url: 'https://example.com/light.jpg', darkSchemeUrl: 'https://example.com/dark.jpg' }
    simulateDecodedImages()
    mockFetch()
    await mount()
    await markDarkReady()
    const css = document.querySelector('style[data-plugin-css="deepseek-harness-background/styles"]')?.textContent ?? ''
    // Both the veil colour and the layer visibility must be keyed on the SAME
    // attribute in the SAME stylesheet — that is what makes the flip atomic.
    // A JS-driven swap (observer + fetch) is what used to let the veil turn
    // dark while the light art was still on screen.
    expect(css).toMatch(/body\[data-ds-dark-theme\]\[data-dsh-bg-darkready\] \.dsh-bg-scrim/)
    expect(css).toMatch(/body\[data-ds-dark-theme\]\[data-dsh-bg-darkready\] \.dsh-bg-layer \.dsh-bg-image\[data-scheme="dark"\]/)
    expect(css).toMatch(/body\[data-ds-dark-theme\]\[data-dsh-bg-darkready\] \.dsh-bg-layer \.dsh-bg-image\[data-scheme="light"\]/)
    // And no observer-driven repaint is registered for the art: flipping the
    // attribute alone must be enough.
    document.body.dataset.dsDarkTheme = ''
    expect(paintedUrl()).toBe('https://example.com/dark.jpg')
  })

  it('paints the dark art in light mode when only the dark slot is set', async () => {
    // Symmetric fallback: a dark-only section must never hand the shell a
    // transparent frame over a bare page.
    section = { ...SECTION, uploadId: '', url: '', darkUploadId: '', darkSchemeUrl: 'https://example.com/dark-only.jpg' }
    mockFetch()
    await mount()
    // Both layers point at the one picture, so either scheme paints it.
    expect(paintedUrl()).toBe('https://example.com/dark-only.jpg')
    expect(document.body.getAttribute('data-dsh-bg')).toBe('on')
  })

  it('keeps the light image in dark mode when no dark art is set', async () => {
    section = { ...SECTION, uploadId: '', url: 'https://example.com/only.jpg', darkUploadId: '', darkSchemeUrl: '' }
    mockFetch()
    await mount()
    document.body.dataset.dsDarkTheme = ''
    await vi.waitFor(() => {
      expect(document.body.style.getPropertyValue('--dsw-specific-input-major')).not.toBe('')
    })
    // The fallback resolves both layers to the same url, so the flip paints
    // the identical picture: invisible regardless of the stylesheet.
    expect(layerImg('light')?.getAttribute('src')).toBe('https://example.com/only.jpg')
    expect(layerImg('dark')?.getAttribute('src')).toBe('https://example.com/only.jpg')
    expect(paintedUrl()).toBe('https://example.com/only.jpg')
    expect(document.body.getAttribute('data-dsh-bg')).toBe('on')
  })

  it('paints from the dark pair when the app starts in the dark scheme', async () => {
    document.body.dataset.dsDarkTheme = ''
    section = {
      ...SECTION, uploadId: '', url: 'https://example.com/light.jpg',
      darkUploadId: 'up-dark', darkSchemeUrl: '',
    }
    simulateDecodedImages()
    mockFetch()
    await mount()
    await markDarkReady()
    expect(layerImg('dark')?.getAttribute('src')).toContain('/api/bg-wallpaper/image/up-dark')
    expect(paintedUrl()).toContain('/api/bg-wallpaper/image/up-dark')
  })

  it('renders a URL source directly when no upload is selected', async () => {
    section = { ...SECTION, uploadId: '', url: 'https://example.com/a.jpg' }
    mockFetch()
    await mount()
    expect(layerImg('light')?.getAttribute('src')).toBe('https://example.com/a.jpg')
  })

  it('releases the frame tokens when enabled without any wallpaper source', async () => {
    mockFetch()
    await mount()
    // Painting with a source owns transparent frame fills…
    expect(document.body.style.getPropertyValue('--dsw-alias-bg-base')).toBe('transparent')
    expect(document.body.style.getPropertyValue('--dsw-specific-sidebar-fill')).toBe('transparent')
    // …and a sourceless "enabled" section must hand them back, or the shell
    // stays transparent over the bare page with nothing behind it.
    section = { ...SECTION, uploadId: '', url: '' }
    await settingsClient.load()
    await vi.waitFor(() => {
      expect(layer()).toBeNull()
      expect(document.body.style.getPropertyValue('--dsw-alias-bg-base')).toBe('')
      expect(document.body.style.getPropertyValue('--dsw-specific-sidebar-fill')).toBe('')
    })
  })

  it('retracts the layers when the section disables the background', async () => {
    mockFetch()
    await mount()
    expect(layer()).not.toBeNull()

    section = { ...SECTION, enabled: false }
    await settingsClient.load()
    await vi.waitFor(() => {
      expect(layer()).toBeNull()
      expect(scrim()).toBeNull()
    })
    expect(document.body.getAttribute('data-dsh-bg')).toBeNull()
  })

  it('retracts every owned property and node on fiber dispose', async () => {
    document.body.style.backgroundImage = 'url(previous.png)'
    mockFetch()
    await mount()
    expect(layer()).not.toBeNull()

    await fiber?.dispose()
    fiber = undefined
    expect(layer()).toBeNull()
    expect(scrim()).toBeNull()
    expect(document.body.getAttribute('data-dsh-bg')).toBeNull()
    expect(document.body.style.getPropertyValue('--bg-scrim')).toBe('')
    // The original background-image was restored.
    expect(document.body.style.backgroundImage).toBe('url("previous.png")')
  })

  it('paints ONLY the whitelisted glass tokens and leaves the rest official', async () => {
    mockFetch()
    await mount()
    const style = document.body.style
    // Whitelist: composer input stack, message bubbles, the markdown code
    // surfaces, and the agent task strip family (--dsw-specific-tip).
    for (const token of [
      '--dsw-specific-input-major', '--dsw-specific-bubble',
      '--dsw-alias-markdown-code-block', '--dsw-alias-markdown-code-block-banner',
      '--dsw-alias-markdown-inline-code', '--dsw-specific-tip',
    ]) {
      expect(style.getPropertyValue(token), token).toContain('rgba(')
    }
    // Rollback contract: menus, dialog/settings layers, generic layers,
    // platform rows, overlays, selectors, buttons, sidebar items, hover
    // fills and accents are NOT overridden — they keep official paints so
    // reading surfaces (settings UI, tooltips, dropdowns) stay legible.
    for (const token of [
      '--dsw-specific-menu', '--dsw-specific-selector',
      '--dsw-alias-bg-layer-1', '--dsw-alias-bg-layer-2', '--dsw-alias-bg-layer-3',
      '--dsw-alias-bg-module-platform', '--dsw-alias-bg-overlay',
      '--dsw-alias-button-elevated-fill', '--dsw-alias-button-floating-fill',
      '--dsw-alias-button-floating-hover', '--dsw-alias-button-ghost-active-fill',
      '--dsw-alias-button-tool-bar-fill', '--dsw-alias-button-tool-bar-hover',
      '--dsw-specific-sidebar-nav-item-hover', '--dsw-specific-sidebar-nav-item-active',
      '--dsw-alias-interactive-bg-hover-solid',
      '--dsw-alias-button-info-fill', '--dsw-alias-tooltip-bg',
      '--dsw-alias-state-warn-tertiary', '--dsw-alias-state-business-tertiary',
      '--dsw-alias-state-success-tertiary',
    ]) {
      expect(style.getPropertyValue(token), token).toBe('')
    }
  })

  it('clears every whitelisted token and the glass gate at maximum panel opacity', async () => {
    mockFetch()
    await mount()
    section = { ...SECTION, panelOpacity: 1 }
    await settingsClient.load()
    await vi.waitFor(() => {
      expect(document.body.style.getPropertyValue('--dsw-specific-input-major')).toBe('')
    })
    for (const token of [
      '--dsw-specific-bubble', '--dsw-alias-markdown-code-block',
      '--dsw-alias-markdown-inline-code', '--dsw-specific-tip',
    ]) {
      expect(document.body.style.getPropertyValue(token), token).toBe('')
    }
    // The explicit-fill rules (chrome buttons, subagent popover, preview
    // badge) key on this attribute — it must go with the glass.
    expect(document.body.getAttribute('data-dsh-bg-glass')).toBeNull()
  })

  it('sets the glass gate while the glass is on and removes it on disable', async () => {
    mockFetch()
    await mount()
    expect(document.body.getAttribute('data-dsh-bg-glass')).toBe('on')
    section = { ...SECTION, enabled: false }
    await settingsClient.load()
    await vi.waitFor(() => {
      expect(document.body.getAttribute('data-dsh-bg-glass')).toBeNull()
    })
  })

  it('restores a pre-existing whitelisted token value on dispose', async () => {
    document.body.style.setProperty('--dsw-specific-tip', 'rgb(1, 2, 3)')
    mockFetch()
    await mount()
    expect(document.body.style.getPropertyValue('--dsw-specific-tip')).toContain('rgba(')
    await fiber?.dispose()
    fiber = undefined
    expect(document.body.style.getPropertyValue('--dsw-specific-tip')).toBe('rgb(1, 2, 3)')
  })

  it('injects blur/sheen anchors for exactly the whitelisted surfaces', async () => {
    mockFetch()
    await mount()
    const cssTag = document.querySelector('style[data-plugin-css="deepseek-harness-background/styles"]')
    const cssText = cssTag?.textContent ?? ''
    // Composer + bubbles (tooltip suffix excluded), code surfaces incl.
    // inline code and the sticky banner wrap, tool IO + skill cards.
    expect(cssText).toContain('[data-composer-card]')
    expect(cssText).toContain('[class*="_bubble"]:not([role="tooltip"])')
    expect(cssText).toContain('.md-code-block')
    expect(cssText).toContain('[data-terminal]')
    expect(cssText).toContain('_ioCard')
    expect(cssText).toContain('_instructionsCard')
    expect(cssText).toContain(':not(pre) > code')
    expect(cssText).toContain('_bannerWrap')
    // Whitelisted chrome buttons (explicit fills behind the glass gate).
    expect(cssText).toContain('_newSession')
    expect(cssText).toContain('[data-composer-card] [class*="_add"]')
    expect(cssText).toContain('_toBottom')
    expect(cssText).toContain('data-dsh-bg-glass')
    // The new-session anchor is an ELEMENT test on the button, not another
    // suffix exclusion: 0.1.7-rc.2 nested `newSessionLabelMask` /
    // `newSessionContent` / `newSessionShortcut` inside the control, and the
    // old `:not([class*="Label"])` form left a composer-sized second box on
    // `…Content` (plus a third appearing on hover). glass-anchors.spec.ts
    // asserts the match SET against the real host markup; the sweep below
    // only fails when an anchor disappears outright.
    expect(cssText).not.toContain(':not([class*="Label"])')
    expect(cssText).toContain('[class*="_toBottom"]:not([class*="Slot"])')
    // Unified recipe: chrome buttons + popover fill from the composer token,
    // badge keeps its hue via color-mix on the shared alpha var, and NO
    // surface caps the blur away from the glass-blur slider or pins a fixed
    // heavier fill.
    expect(cssText).toContain('var(--dsw-specific-input-major)')
    expect(cssText).toContain('color-mix(in srgb')
    expect(cssText).not.toContain('min(var(--bg-glass-blur')
    expect(cssText).not.toContain('rgba(255, 255, 255, 0.62')
    expect(cssText).not.toContain('rgba(255, 255, 255, 0.9)')
    // Subagent lineage popover + home hero preview badge.
    expect(cssText).toContain('[role="tree"][class*="_menu"]')
    expect(cssText).toContain('_previewBadge')
    // Composer dock family (task strips + takeover panels): frosted via the
    // components' own stable data attributes + structural children.
    expect(cssText).toContain('[data-testid="todo-panel"]')
    expect(cssText).toContain('[data-goal-bar] > div')
    expect(cssText).toContain('[data-queue-dock] > div')
    expect(cssText).toContain('[data-approval-key] > div')
    expect(cssText).toContain('[data-question-key] > section')
    expect(cssText).toContain('[data-plan-review-key] > section')
    // Load-earlier history button gets the explicit chrome-button recipe;
    // the build badge gains the blur chain under the glass gate.
    expect(cssText).toContain('[class*="_older"] button')
    expect(cssText).toContain('body[data-dsh-bg-glass] [class*="_buildVersion"]')
    // 0.1.7 turn deliverables (changed-files card + its diff hover preview),
    // the re-anchored turn rail, the New Session element test, and the
    // markdown-inline-code compound — all compared against the canonical
    // selector list glass-anchors.spec.ts evaluates against the host markup.
    for (const { name, selector } of GLASS_ANCHORS) {
      expect(cssText, name).toContain(selector)
    }
    // The Platform overlay ground is the one INVERSE anchor: it keeps a surface
    // OPAQUE where the wallpaper would otherwise hand it --dsw-alias-bg-base as
    // transparent, and it keys on data-dsh-bg rather than on the glass gate.
    expect(cssText).toContain(PLATFORM_OVERLAY)
    expect(cssText).toContain(PLATFORM_OVERLAY_DARK)
    // The other inverse anchors: surfaces whose own base ground is the mask
    // over the prose scrolling under them, in both schemes.
    for (const { name, selector } of [...BASE_GROUND_SURFACES, ...BASE_GROUND_SURFACES_DARK]) {
      expect(cssText, name).toContain(selector)
    }
    // Empty-state hero glow no longer exists upstream (its rule is gone too).
    expect(cssText).not.toContain('_heroGlow')
    // Rollback: no blanket anchors for menus/dialogs/panels/cards/toasts/
    // toolbars/send/rail, and no HoverCard ink re-scope.
    expect(cssText).not.toContain('[role="menu"]')
    expect(cssText).not.toContain('_dialog')
    expect(cssText).not.toContain('_panel')
    expect(cssText).not.toContain('[class*="_card"]')
    expect(cssText).not.toContain('_toast')
    expect(cssText).not.toContain('_toolbar')
    expect(cssText).not.toContain('_primary')
    expect(cssText).not.toContain('class$="_rail"')
    expect(cssText).not.toContain('--dsw-hovercard-bg')
  })

  it('calibrates the glass exposure: dimmed in light, lifted in dark', async () => {
    mockFetch()
    await mount()
    const style = document.body.style
    // Light scheme: no brightness boost and a halved sheen, so bright
    // wallpapers no longer blow out through the stacked glass layers.
    expect(style.getPropertyValue('--bg-glass-brightness')).toBe('0.98')
    expect(style.getPropertyValue('--bg-glass-sheen')).toBe('0.07')
    expect(style.getPropertyValue('--bg-glass-sheen-mid')).toBe('0.02')
    // Saturate rides a gentler capped slope: 1.1 + blur * 0.02 (max 1.6).
    expect(style.getPropertyValue('--bg-glass-saturate')).toBe('1.42')
    // Bare alpha knobs: every glass surface shares one curve (panelOpacity
    // 0.15 -> base 0.142 light, hover boost capped at 0.9).
    expect(style.getPropertyValue('--bg-glass-alpha')).toBe('0.142')
    expect(style.getPropertyValue('--bg-glass-alpha-strong')).toBe('0.213')
    // Dark scheme keeps the reference engine's slight lift + full sheen and
    // the dimmed dark alpha.
    document.body.dataset.dsDarkTheme = ''
    await vi.waitFor(() => {
      expect(style.getPropertyValue('--bg-glass-brightness')).toBe('1.04')
      expect(style.getPropertyValue('--bg-glass-sheen')).toBe('0.16')
      expect(style.getPropertyValue('--bg-glass-sheen-mid')).toBe('0.05')
      expect(style.getPropertyValue('--bg-glass-alpha')).toBe('0.071')
    })
  })

  it('neutralizes the exposure once the glass turns off', async () => {
    mockFetch()
    await mount()
    section = { ...SECTION, panelOpacity: 1 }
    await settingsClient.load()
    await vi.waitFor(() => {
      expect(document.body.style.getPropertyValue('--dsw-specific-input-major')).toBe('')
    })
    expect(document.body.style.getPropertyValue('--bg-glass-brightness')).toBe('1')
  })

  it('mirrors the calibrated exposure on the settings preview surface', async () => {
    const el = document.createElement('div')
    paintPreviewSurface(el, { ...SECTION })
    expect(el.style.getPropertyValue('--bg-glass-brightness')).toBe('0.98')
    expect(el.style.getPropertyValue('--bg-glass-saturate')).toBe('1.42')
    document.body.dataset.dsDarkTheme = ''
    paintPreviewSurface(el, { ...SECTION })
    expect(el.style.getPropertyValue('--bg-glass-brightness')).toBe('1.04')
    delete document.body.dataset.dsDarkTheme
    // Glass off (panelOpacity 1): the preview filter goes fully neutral.
    paintPreviewSurface(el, { ...SECTION, panelOpacity: 1 })
    expect(el.style.getPropertyValue('--bg-glass-brightness')).toBe('1')
    expect(el.style.getPropertyValue('--bg-glass-blur')).toBe('0px')
  })

  it('hides a broken wallpaper image once and recovers when the source changes', async () => {
    mockFetch()
    await mount()
    const image = img()
    expect(image).not.toBeNull()
    // jsdom never loads images — simulate the network failure the onerror
    // handler is registered for.
    image?.dispatchEvent(new Event('error'))
    expect(image?.dataset.failed).toBe('1')
    expect(image?.style.visibility).toBe('hidden')
    // A repeated error event must not re-warn or re-hide (idempotent).
    image?.dispatchEvent(new Event('error'))
    expect(image?.dataset.failed).toBe('1')
    // Switching to another source clears the failure state and retries.
    section = { ...SECTION, uploadId: '', url: 'https://example.com/b.jpg' }
    await settingsClient.load()
    await vi.waitFor(() => {
      expect(img()?.getAttribute('src')).toBe('https://example.com/b.jpg')
    })
    expect(img()?.dataset.failed).toBeUndefined()
    expect(img()?.style.visibility).toBe('')
  })

  it('updates ONLY the glass surface tokens when the panel-opacity knob moves', async () => {
    mockFetch()
    await mount()
    const before = document.body.style.getPropertyValue('--dsw-specific-input-major')
    paintBackgroundKnob('panelOpacity', 0.8)
    const after = document.body.style.getPropertyValue('--dsw-specific-input-major')
    expect(after).not.toBe('')
    expect(after).not.toBe(before)
    // The knob adopted into the stored section: a later theme flip repaints
    // with the NEW opacity (dark alpha for 0.8 differs from dark alpha for
    // 0.15), not the stale mounted one.
    const knobLight = after
    document.body.dataset.dsDarkTheme = ''
    await vi.waitFor(() => {
      const dark = document.body.style.getPropertyValue('--dsw-specific-input-major')
      expect(dark).not.toBe('')
      expect(dark).not.toBe(knobLight)
    })
    delete document.body.dataset.dsDarkTheme
    // Maxing the slider still restores the official opaque surfaces.
    paintBackgroundKnob('panelOpacity', 1)
    expect(document.body.getAttribute('data-dsh-bg-glass')).toBeNull()
    expect(document.body.style.getPropertyValue('--dsw-specific-input-major')).toBe('')
  })

  it('keeps official opaque surfaces when the panel-opacity knob moves without a wallpaper source', async () => {
    section = { ...SECTION, uploadId: '', url: '' }
    mockFetch()
    await mount()
    expect(document.body.getAttribute('data-dsh-bg-glass')).toBeNull()
    paintBackgroundKnob('panelOpacity', 0.2)
    expect(document.body.getAttribute('data-dsh-bg-glass')).toBeNull()
    expect(document.body.style.getPropertyValue('--dsw-specific-input-major')).toBe('')
  })

  it('is a no-op while the transport has not loaded', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: false,
      json: async () => ({ ok: false }),
    }) as Response))
    const ctx = new Context()
    ctx.provide('slots', { inject: () => () => {}, register: () => () => {} } as never)
    ctx.provide('locale', { register: () => () => {} } as never)
    ctx.provide('sessions', { binding: () => undefined } as never)
    const f = ctx.plugin({ apply })
    await f.await()
    fiber = f
    await vi.waitFor(() => {
      expect(settingsClient.getSnapshot().status).toBe('error')
    })
    expect(layer()).toBeNull()
  })
})
