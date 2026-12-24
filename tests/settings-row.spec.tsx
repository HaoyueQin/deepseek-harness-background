// @vitest-environment jsdom
/**
 * Settings row surface contract: renders the preview card, the stepped
 * sliders (5% snap for ratios), and defers persistence to gesture release —
 * the previous implementation saved on every onChange tick, which made the
 * slider janky. The transport fetch is mocked; the row renders with React.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { RenderResult } from '@testing-library/react'
import { paintBackground } from '../src/client/backdrop.ts'
import { BackgroundSettingsRow } from '../src/client/SettingsRow.tsx'
import { settingsClient, type SaveResult } from '../src/client/settings-client.ts'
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

/** In-memory store the mock fetch reads/writes. */
let persisted: BackgroundSettings = { ...SECTION }

const t = (key: string): string => key

beforeEach(() => {
  persisted = { ...SECTION }
  settingsClient.load = vi.fn(async () => {
    ;(settingsClient as unknown as { snapshot: unknown }).snapshot = { status: 'ready', value: { ...persisted } }
  })
  settingsClient.save = vi.fn(async (section: BackgroundSettings): Promise<SaveResult> => {
    persisted = { ...section }
    ;(settingsClient as unknown as { snapshot: unknown }).snapshot = { status: 'ready', value: { ...section } }
    return 'ok'
  })
  settingsClient.upload = vi.fn(async () => null)
  void settingsClient.load()
})

afterEach(() => {
  cleanup()
  document.body.removeAttribute('data-dsh-bg')
  document.body.removeAttribute('data-dsh-bg-darkready')
  delete document.body.dataset.dsDarkTheme
  document.body.style.cssText = ''
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function renderRow(): RenderResult {
  return render(<BackgroundSettingsRow t={t} />)
}

/** CSS Modules hash the class names; match by suffix so jsdom works too. */
function byLocal(local: string): HTMLElement | null {
  return document.querySelector(`[class$="${local}"]`)
}

function byLocalAny(local: string): HTMLElement | null {
  return document.querySelector(`[class*="${local}"]`)
}

describe('BackgroundSettingsRow legacy migration notice', () => {
  it('announces a recovered pre-0.1.7 section and lets the user dismiss it', async () => {
    ;(settingsClient as unknown as { snapshot: unknown }).snapshot = {
      status: 'ready', value: { ...persisted }, migrated: { from: 'settings.yaml.imported' },
    }
    const view = renderRow()
    await screen.findByText('background.migratedNotice')
    fireEvent.click(screen.getByText('background.migratedDismiss'))
    expect(screen.queryByText('background.migratedNotice')).toBeNull()
    view.unmount()
  })

  it('says nothing on an ordinary load', async () => {
    renderRow()
    await screen.findByText('background.title')
    expect(screen.queryByText('background.migratedNotice')).toBeNull()
  })
})

describe('BackgroundSettingsRow', () => {
  it('shows the fixed enhancement copy (supported dsh >= 0.1.2-rc.1)', async () => {
    // The official frame-style rail is always present on the supported dsh
    // baseline, so the row copy is the fixed enhancement form — no kernel
    // generation detection needed.
    const view = renderRow()
    await screen.findByText('background.timelineEnhance')
    expect(screen.getByText('background.timelineEnhanceNarrowHint')).not.toBeNull()
    expect(screen.queryByText('background.timelineEnhanceHint')).toBeNull()
    expect(screen.queryByText('background.timeline')).toBeNull()
    view.unmount()
  })

  it('renders the preview surface, source controls and effect sliders', async () => {
    renderRow()
    await screen.findByText('background.opacity')
    expect(byLocalAny('preview')).not.toBeNull()
    expect(byLocalAny('previewImg')).not.toBeNull()
    // Five sliders + fit segmented control.
    const ranges = document.querySelectorAll('input[type="range"]')
    expect(ranges).toHaveLength(5)
    expect(byLocalAny('segGroup')).not.toBeNull()
    expect(document.querySelector('input[type="file"]')).not.toBeNull()
    expect(byLocalAny('urlInput')).not.toBeNull()
  })

  it('snaps ratio sliders to 5% steps and px sliders to fine steps', async () => {
    renderRow()
    await screen.findByText('background.opacity')
    const ranges = document.querySelectorAll('input[type="range"]') as NodeListOf<HTMLInputElement>
    const spec = Object.fromEntries(
      [...ranges].map((r) => [r.getAttribute('aria-label'), r.step]),
    )
    expect(spec['background.opacity']).toBe('0.05')
    expect(spec['background.scrim']).toBe('0.05')
    expect(spec['background.panelOpacity']).toBe('0.05')
    expect(spec['background.blur']).toBe('1')
    expect(spec['background.wallpaperBlur']).toBe('2')
  })

  it('writes the live preview variables while dragging and persists on release', async () => {
    // Activate a real background first so the slider drag exercises the
    // painter's single-knob hot path against an applied section.
    paintBackground({ ...persisted, enabled: true })
    renderRow()
    await screen.findByText('background.opacity')
    const slider = document.querySelector('input[type="range"]') as HTMLInputElement
    fireEvent.input(slider, { target: { value: '0.5' } })
    // Live preview: the variable lands on body and the preview surface
    // immediately (the parent .preview element precedes its children in DOM
    // order, so [class*="preview"] resolves to the container)…
    expect(document.body.style.getPropertyValue('--bg-opacity')).toBe('0.5')
    const preview = byLocalAny('preview')
    expect(preview?.style.getPropertyValue('--bg-opacity')).toBe('0.5')
    // …but nothing is persisted yet (release commits).
    expect(persisted.opacity).toBe(1)
    fireEvent.pointerUp(slider)
    await waitFor(() => {
      expect(persisted.opacity).toBe(0.5)
    })
  })

  it('commits a keyboard slider change on the key-up release', async () => {
    paintBackground({ ...persisted, enabled: true })
    renderRow()
    await screen.findByText('background.opacity')
    const slider = document.querySelector('input[type="range"]') as HTMLInputElement
    fireEvent.input(slider, { target: { value: '0.4' } })
    expect(persisted.opacity).toBe(1)
    fireEvent.keyUp(slider, { key: 'ArrowRight' })
    await waitFor(() => {
      expect(persisted.opacity).toBe(0.4)
    })
  })

  it('previews the panel-opacity effect on the glass bubble', async () => {
    paintBackground({ ...persisted, enabled: true })
    renderRow()
    await screen.findByText('background.opacity')
    const preview = byLocalAny('preview')
    // Default panelOpacity (0.15) renders a translucent white veil.
    expect(preview?.style.getPropertyValue('--bg-preview-glass')).toMatch(/^rgba\(255, 255, 255, 0\.\d+\)$/)
    // Dragging the panel-opacity slider to its max turns the bubble opaque
    // and switches the blur off, mirroring the live surface at 100%.
    const panel = [...document.querySelectorAll('input[type="range"]')]
      .find((r) => r.getAttribute('aria-label') === 'background.panelOpacity') as HTMLInputElement
    fireEvent.input(panel, { target: { value: '1' } })
    expect(preview?.style.getPropertyValue('--bg-preview-glass')).toBe('var(--dsw-alias-bg-layer-1)')
    expect(preview?.style.getPropertyValue('--bg-glass-blur')).toBe('0px')
  })

  it('edits the dark slot independently and persists it next to the light one', async () => {
    paintBackground({ ...persisted, enabled: true })
    renderRow()
    await screen.findByText('background.opacity')
    // The dark slot starts empty and says it follows the light art.
    const darkChip = screen.getByRole('button', { name: /background\.schemeDark/ })
    expect(darkChip.textContent).toContain('background.schemeFollowLight')
    fireEvent.click(darkChip)
    // With no dark art yet the card and hint say the light image stands in.
    await screen.findByText('background.schemeFallsBackToLight')
    const input = byLocalAny('urlInput') as HTMLInputElement
    fireEvent.change(input, { target: { value: 'https://example.com/dark.jpg' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => {
      expect(persisted.darkSchemeUrl).toBe('https://example.com/dark.jpg')
    })
    // The light slot is untouched by the dark edit.
    expect(persisted.uploadId).toBe('up-abc')
    expect(persisted.url).toBe('')
    // The chip stops advertising the light fallback once dark art exists.
    expect(screen.getByRole('button', { name: /background\.schemeDark/ }).textContent)
      .not.toContain('background.schemeFollowLight')
  })

  it('clears only the selected slot', async () => {
    persisted = { ...SECTION, darkUploadId: 'up-dark' }
    await settingsClient.load()
    renderRow()
    await screen.findByText('background.opacity')
    fireEvent.click(screen.getByRole('button', { name: /background\.schemeDark/ }))
    await screen.findByText('background.schemeDarkHint')
    expect(screen.queryByText('background.schemeFallsBackToLight')).toBeNull()
    // Two "clear dark image" affordances (title-row chip + bottom row).
    const clear = screen.getAllByText('background.clearSlotDark')[0] as HTMLElement
    fireEvent.click(clear)
    await waitFor(() => {
      expect(persisted.darkUploadId).toBe('')
    })
    // The light art survives the dark-slot clear.
    expect(persisted.uploadId).toBe('up-abc')
  })

  it('never overwrites a half-typed url when the scheme flips', async () => {
    paintBackground({ ...persisted, enabled: true })
    renderRow()
    await screen.findByText('background.opacity')
    const input = byLocalAny('urlInput') as HTMLInputElement
    fireEvent.change(input, { target: { value: 'https://exa' } })
    // The app flips to dark while the user is still typing.
    document.body.dataset.dsDarkTheme = ''
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /background\.schemeDark/ }).getAttribute('aria-pressed')).toBe('true')
    })
    expect((byLocalAny('urlInput') as HTMLInputElement).value).toBe('https://exa')
    delete document.body.dataset.dsDarkTheme
  })

  it('keeps the dark slot url in the box after a shared-knob save (never writing lightUrl to darkSchemeUrl)', async () => {
    persisted = {
      ...SECTION,
      uploadId: '',
      url: 'https://example.com/light.jpg',
      darkUploadId: '',
      darkSchemeUrl: 'https://example.com/dark.jpg',
    }
    await settingsClient.load()
    renderRow()
    await screen.findByText('background.opacity')
    fireEvent.click(screen.getByRole('button', { name: /background\.schemeDark/ }))
    const input = byLocalAny('urlInput') as HTMLInputElement
    expect(input.value).toBe('https://example.com/dark.jpg')

    vi.useFakeTimers()
    try {
      const slider = document.querySelector('input[type="range"]') as HTMLInputElement
      fireEvent.input(slider, { target: { value: '0.5' } })
      fireEvent.pointerUp(slider)
      await vi.advanceTimersByTimeAsync(200)
      expect(persisted.opacity).toBe(0.5)
      // The box still mirrors the SELECTED (dark) slot, not the light slot.
      expect(input.value).toBe('https://example.com/dark.jpg')
      // Pressing Enter afterwards must therefore leave darkSchemeUrl intact.
      fireEvent.keyDown(input, { key: 'Enter' })
      await vi.advanceTimersByTimeAsync(50)
      expect(persisted.darkSchemeUrl).toBe('https://example.com/dark.jpg')
    } finally {
      vi.useRealTimers()
    }
  })

  it('resyncs the url box on a scheme flip once the typed url has been submitted', async () => {
    delete document.body.dataset.dsDarkTheme
    renderRow()
    await screen.findByText('background.opacity')
    const input = byLocalAny('urlInput') as HTMLInputElement
    fireEvent.change(input, { target: { value: 'https://example.com/new-light.jpg' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => { expect(persisted.url).toBe('https://example.com/new-light.jpg') })

    // The slot was never hand-picked, so a theme flip moves the selection to
    // the dark slot and the box follows it once the earlier draft is saved.
    document.body.dataset.dsDarkTheme = ''
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /background\.schemeDark/ }).getAttribute('aria-pressed')).toBe('true')
    })
    expect(input.value).toBe('')
  })

  it('never overwrites url text typed while a save is still in flight', async () => {
    persisted = { ...SECTION, uploadId: '', url: 'https://example.com/light.jpg' }
    await settingsClient.load()
    let release!: (result: SaveResult) => void
    const gated = new Promise<SaveResult>((resolve) => { release = resolve })
    settingsClient.save = vi.fn(() => gated)
    renderRow()
    await screen.findByText('background.opacity')
    const input = byLocalAny('urlInput') as HTMLInputElement
    expect(input.value).toBe('https://example.com/light.jpg')

    vi.useFakeTimers()
    try {
      // Fit commits immediately through saveNow (no debounce timer).
      fireEvent.click(screen.getByRole('button', { name: 'background.contain' }))
      expect(settingsClient.save).toHaveBeenCalledTimes(1)
      // Keystrokes typed while the POST is in flight belong to the user.
      fireEvent.change(input, { target: { value: 'https://example.com/typing.jpg' } })
      release('ok')
      await vi.advanceTimersByTimeAsync(50)
      expect(input.value).toBe('https://example.com/typing.jpg')
    } finally {
      vi.useRealTimers()
    }
  })

  it('rejects a non-http(s) url with an error and saves nothing', async () => {
    renderRow()
    await screen.findByText('background.opacity')
    const input = byLocalAny('urlInput') as HTMLInputElement
    fireEvent.change(input, { target: { value: 'file:///C:/x.png' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    // The draft source stays empty and nothing persisted.
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe('background.invalidUrl')
    })
    expect(persisted.url).toBe('')
    expect(persisted.uploadId).toBe('up-abc')
  })

  it('aligns percentage sliders: equal percentages sit at equal track positions', async () => {
    persisted = { ...SECTION, opacity: 0.5, scrim: 0.5 }
    await settingsClient.load()
    renderRow()
    await screen.findByText('background.opacity')
    const fill = (label: string): string => {
      const el = [...document.querySelectorAll('input[type="range"]')]
        .find((r) => r.getAttribute('aria-label') === label) as HTMLInputElement
      return el.style.getPropertyValue('--bg-fill')
    }
    // Every percent-unit slider shares one 0..1 domain, so the same displayed
    // percentage puts every thumb at the same fraction of its track.
    expect(fill('background.opacity')).toBe('50%')
    expect(fill('background.scrim')).toBe('50%')
  })

  it('does not adopt a superseded save (an older save resolving after a newer one)', async () => {
    let release!: (result: SaveResult) => void
    const gated = new Promise<SaveResult>((resolve) => { release = resolve })
    let posts = 0
    settingsClient.save = vi.fn((section: BackgroundSettings): Promise<SaveResult> => {
      posts += 1
      if (posts === 1) return gated
      // The newer save commits and owns the snapshot.
      persisted = { ...section }
      ;(settingsClient as unknown as { snapshot: unknown }).snapshot = { status: 'ready', value: { ...section } }
      return Promise.resolve('ok')
    })
    paintBackground({ ...persisted, enabled: true })
    const view = renderRow()
    await screen.findByText('background.opacity')
    vi.useFakeTimers()
    try {
      const slider = document.querySelector('input[type="range"]') as HTMLInputElement
      // Gesture 1 → save #1 hangs; gesture 2 → save #2 commits 0.6.
      fireEvent.input(slider, { target: { value: '0.3' } })
      fireEvent.pointerUp(slider)
      await vi.advanceTimersByTimeAsync(120)
      expect(posts).toBe(1)
      fireEvent.input(slider, { target: { value: '0.6' } })
      fireEvent.pointerUp(slider)
      await vi.advanceTimersByTimeAsync(120)
      expect(persisted.opacity).toBe(0.6)
      // The older save resolves late, displaced — the draft must stay at 0.6.
      release('superseded')
      await vi.advanceTimersByTimeAsync(0)
      expect(slider.value).toBe('0.6')
      expect(screen.queryByRole('alert')).toBeNull()
    } finally {
      vi.useRealTimers()
      view.unmount()
    }
  })

  it('flushes a pending debounced commit on unmount exactly once', async () => {
    paintBackground({ ...persisted, enabled: true })
    const view = renderRow()
    await screen.findByText('background.opacity')
    vi.useFakeTimers()
    try {
      const slider = document.querySelector('input[type="range"]') as HTMLInputElement
      fireEvent.input(slider, { target: { value: '0.5' } })
      fireEvent.pointerUp(slider)
      // Unmount inside the debounce window: the armed commit must fire now.
      await vi.advanceTimersByTimeAsync(50)
      view.unmount()
      await vi.advanceTimersByTimeAsync(200)
      expect(persisted.opacity).toBe(0.5)
      expect(settingsClient.save).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('drops the dirty flag when a save fails (no stale flush on unmount)', async () => {
    paintBackground({ ...persisted, enabled: true })
    settingsClient.save = vi.fn(async (): Promise<SaveResult> => 'failed')
    settingsClient.flush = vi.fn(async () => {})
    const view = renderRow()
    await screen.findByText('background.opacity')
    vi.useFakeTimers()
    try {
      const slider = document.querySelector('input[type="range"]') as HTMLInputElement
      fireEvent.input(slider, { target: { value: '0.5' } })
      fireEvent.pointerUp(slider)
      await vi.advanceTimersByTimeAsync(200)
      expect(screen.queryByRole('alert')).not.toBeNull()
      // The failed save settled: unmount must not treat it as an in-flight
      // write and flush (regression: dirtyRef stayed set on failure).
      view.unmount()
      await vi.advanceTimersByTimeAsync(100)
      expect(settingsClient.flush).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not re-save on unmount when the debounced commit already ran', async () => {
    paintBackground({ ...persisted, enabled: true })
    const view = renderRow()
    await screen.findByText('background.opacity')
    vi.useFakeTimers()
    try {
      const slider = document.querySelector('input[type="range"]') as HTMLInputElement
      fireEvent.input(slider, { target: { value: '0.5' } })
      fireEvent.pointerUp(slider)
      // Let the debounce elapse naturally: the gesture is fully committed.
      await vi.advanceTimersByTimeAsync(200)
      expect(settingsClient.save).toHaveBeenCalledTimes(1)
      view.unmount()
      await vi.advanceTimersByTimeAsync(200)
      // A fired timer must not look like an armed one — no second POST.
      expect(settingsClient.save).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })
})

/**
 * Preview framing (pan) contract: the card mirrors the live viewport ratio,
 * and a `cover` crop with slack on one axis is pannable on that axis only.
 * Drag writes the CSS variables live and commits once on release; arrow keys
 * nudge; the chip and a double-click recenter. jsdom performs no layout, so
 * the card box and the source's natural size are pinned.
 */
describe('BackgroundSettingsRow preview framing', () => {
  const FRAME_W = 400
  const FRAME_H = 300
  let naturalW = 0
  let naturalH = 0

  beforeEach(() => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 768 })
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(FRAME_W)
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(FRAME_H)
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockImplementation(() => naturalW)
    vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockImplementation(() => naturalH)
    // Pointer capture is a no-op under jsdom (there is no active pointer).
    Object.assign(Element.prototype, {
      setPointerCapture: vi.fn(),
      hasPointerCapture: vi.fn(() => false),
      releasePointerCapture: vi.fn(),
    })
    // Run the resize rAF callback synchronously.
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { cb(0); return 1 })
    vi.stubGlobal('cancelAnimationFrame', () => {})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  /** The preview card: the first element whose hashed class carries "preview". */
  function card(): HTMLElement {
    return byLocalAny('preview') as HTMLElement
  }

  /** Fire the image load with a known natural size. */
  function loadSource(w: number, h: number): void {
    naturalW = w
    naturalH = h
    fireEvent.load(byLocalAny('previewImg') as HTMLImageElement)
  }

  it('pans the cover crop on its slack axis and commits once on release', async () => {
    paintBackground({ ...persisted, enabled: true })
    renderRow()
    await screen.findByText('background.opacity')
    // Portrait source in a landscape card: cover fills the width, so the
    // height overflows and the vertical axis is the pannable one.
    loadSource(500, 1000)
    await waitFor(() => { expect(card().getAttribute('data-pan')).toBe('y') })

    fireEvent.pointerDown(card(), { pointerId: 1, clientX: 200, clientY: 100 })
    fireEvent.pointerMove(card(), { pointerId: 1, clientX: 200, clientY: 50 })
    // Live write only: a 50px drag over a 500px overflow moves the offset 0.1.
    expect(document.body.style.getPropertyValue('--bg-offset-y')).toBe('0.6')
    expect(card().style.getPropertyValue('--bg-offset-y')).toBe('0.6')
    expect(persisted.offsetY).toBe(0.5)

    fireEvent.pointerUp(card(), { pointerId: 1 })
    await waitFor(() => { expect(persisted.offsetY).toBeCloseTo(0.6, 5) })
    expect(settingsClient.save).toHaveBeenCalledTimes(1)
  })

  it('offers no pan under a contain fit', async () => {
    persisted = { ...SECTION, fit: 'contain' }
    await settingsClient.load()
    renderRow()
    await screen.findByText('background.opacity')
    loadSource(500, 1000)
    // Letterboxed: nothing overflows, so there is no pan affordance at all —
    // not even a focusable card. The cover case above shows data-pan appears
    // for the same source, so this is the fit gate, not a missing image.
    await waitFor(() => { expect(byLocalAny('previewImg')).not.toBeNull() })
    expect(card().getAttribute('data-pan')).toBeNull()
    expect(card().getAttribute('tabindex')).toBeNull()
  })

  it('nudges with the arrow keys and recenters from the chip', async () => {
    paintBackground({ ...persisted, enabled: true })
    renderRow()
    await screen.findByText('background.opacity')
    loadSource(500, 1000)
    await waitFor(() => { expect(card().getAttribute('data-pan')).toBe('y') })
    // The chip only exists once the crop has left center.
    expect(byLocalAny('previewReset')).toBeNull()

    fireEvent.keyDown(card(), { key: 'ArrowDown' })
    await waitFor(() => { expect(persisted.offsetY).toBeCloseTo(0.52, 5) })
    expect(byLocalAny('previewReset')).not.toBeNull()

    fireEvent.click(byLocalAny('previewReset') as HTMLElement)
    await waitFor(() => { expect(persisted.offsetY).toBe(0.5) })
    expect(byLocalAny('previewReset')).toBeNull()
  })

  it('keeps the preview box on the live viewport ratio', async () => {
    renderRow()
    await screen.findByText('background.opacity')
    // jsdom viewport 1024x768 (4:3) at a 400px frame → a 400x300 card.
    await waitFor(() => { expect(card().style.height).toBe('300px') })
    expect(card().style.width).toBe('400px')

    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1200 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 600 })
    fireEvent(window, new Event('resize'))
    // 2:1 → a 400x200 card at the same width.
    await waitFor(() => { expect(card().style.height).toBe('200px') })
    expect(card().style.width).toBe('400px')
  })
})
