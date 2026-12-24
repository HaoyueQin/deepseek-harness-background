# Architecture & Internals

[English](ARCHITECTURE.md) | [中文](ARCHITECTURE.zh.md)

Deep-dive notes behind the [README](../README.md): how the settings row,
wallpaper layers, host routes, frosted glass, conversation timeline and
third-party glass registry work.

## Settings row & preview

The **settings row** lives in the official General settings section
(`settings.general.item` slot), next to the Appearance row. Its chrome uses
only `--dsw-alias-*` design tokens (buttons / pills / segmented control /
slider track match the official shell); sliders are native `input[type=range]`
with 5% / 1–2px steps and release-commit. The preview card's box is computed
from the live window ratio (shrinking and centering as a whole past a height
cap), and the wallpaper framing is stored as normalized 0..1 offsets mapped
onto `object-position` — so one stored framing holds across every window size
and source.

The row edits one of two source slots at a time (the light / dark segmented
chip above the source controls, defaulting to the app's current scheme and
following a live scheme flip while no slot is hand-picked and the URL box has
no unsaved draft). The preview card renders the **selected slot's** art and
scrim (`data-scheme` on the card), so editing the dark slot from light mode
previews what dark mode will paint. Per-slot clear removes only that slot's
source; the bottom clear-all removes both and disables the section. Both
slots share the effect knobs (opacity, scrim, panel opacity, blur, wallpaper
blur, fit, framing).

## Wallpaper layers & the light/dark swap

Each scheme owns a source pair in the section: `uploadId` / `url` for light
and `darkUploadId` / `darkSchemeUrl` for dark. Within one pair at most one
source is set (checked on the merged section by the host route). A scheme
with no art of its own falls back to the other scheme's art in both
directions, so a single-image section paints the same picture in either
theme and a dark-only section still paints in light mode.

The wallpaper is drawn as a fixed `z-index:-2` layer plus a `z-index:-1`
scrim on `body`, toggled by `data-dsh-bg`; the scrim is white in light mode
and black in dark mode. The swap is pure CSS: both schemes keep their own
mounted `<img>` element (`data-scheme="light"|"dark"`) and the body scheme
attribute (`data-ds-dark-theme`) reveals one and hides the other via
`visibility` (not `display`, so the hidden frame stays decoded and warm).

The dark pairing additionally waits for the dark layer's own frame to be
decoded: `data-dsh-bg-darkready` is published from `decode()` and from the
element's `load` event, guarded by matching the layer's current `src` so
stale callbacks from a superseded source are ignored. The black scrim keys
on the same predicate in the same stylesheet, so a theme flip repaints veil
and picture in one style pass; a slow dark image delays the swap rather than
half-swapping. If the dark source fails outright (`error` — a 404 or network
failure) rather than merely loading slowly, `data-dsh-bg-darkfailed` is set:
the backdrop stops holding the white veil and paints the fallback light art
under the dark black veil so dark-theme light text stays legible; replacing
the dark source clears that fallback and returns to the normal readiness
gate.

Every `apply()` warms the browser decoder for both mounted layers
(`decode()`, best effort). The frosted-glass surface tokens are written from
a JS `MutationObserver` on `data-ds-dark-theme` (they are computed per
scheme); everything else about the swap needs no observer.

## Host routes & uploads

The plugin's own host routes (`/api/bg-wallpaper/*`: `settings`, `upload`,
`image/<id>`) read/write the section and serve uploads with same-origin +
size caps + MIME/signature checks + a path-escape fence. A custom route
family is used because the api-proxy settings allowlist does not expose
third-party namespaces over the settings RPC.

Section writes replace the user layer with a whitelisted merge
(`pickKnown`: current known fields + posted ones) instead of merging blindly,
because the settings layer keeps unknown keys in the document and legacy
fields (e.g. the old `lightUrl`/`darkUrl` pair) would otherwise linger
forever. Both source pairs are validated independently; the dark pair answers
with its own error codes (`invalid-dark-url`, `invalid-dark-upload-id`,
`mutually-exclusive-dark-source`) so failures stay diagnosable.

Uploads live under `$DSH_HOME/deepseek-harness-background/`
(content-addressed ids). When a section is saved, only a previous upload id
that the new section no longer references from either slot is deleted, so
switching images or clearing does not accumulate dead files and an id moving
from the light slot to the dark slot survives. (An upload that is never saved
into the section — e.g. the tab closes right after an upload — can leave one
orphaned file behind.) Disable / uninstall leaves nothing behind.

Settings persist in the official settings document: the `ui-background`
namespace in `$DSH_HOME/settings.yaml` on dsh ≤ 0.1.6, and this plugin's
profile entry in the active profile's patch from dsh 0.1.7 on (a pre-0.1.7
section is adopted once, and the settings row says so).

## Frosted glass: whitelist & explicit rules

Frosted glass is whitelist-scoped, not a blanket. Only the surfaces that
float as small cards over the wallpaper turn into translucent glass
(specular sheen + `backdrop-filter`): the composer card and message bubbles,
code blocks / terminal / diff / tool-IO cards / skill & MCP call cards and
inline code, the agent task strips and their takeover panels (approval /
question / plan review), the chrome buttons (new session, composer plus,
scroll-to-bottom), the plugin manager's Installed/Discover segmented
switcher, the load-earlier history button, the subagent lineage popover, the
sidebar build badge, the turn deliverables cards, the docked stat dialogs,
the account notice, the transcript tool cards the whitelist missed and the
home hero "preview" badge.

Two layers implement it: the painter overrides the whitelisted `--dsw-*`
surface tokens (`--dsw-specific-input-major`, `--dsw-specific-bubble`,
`--dsw-alias-markdown-code-block`, `--dsw-alias-markdown-code-block-banner`,
`--dsw-alias-markdown-inline-code`, `--dsw-specific-tip`), and explicit
`data-dsh-bg-glass`-gated rules carry the full recipe (fill + sheen + blur
chain) for surfaces whose official fills are not token-mediated: the three
chrome buttons, the plugin manager's segmented switcher (track + sliding
indicator), the load-earlier history button, the composer dock family
(TodoPanel / GoalBar / QueueDock and their takeover panels), the subagent
lineage popover, the home hero preview badge, the sidebar build badge, the
changed-files card and its hover preview, delivered file cards, docked stat
dialogs, the sidebar notice card, the timeline hover preview, present /
schedule_create / turn-trigger tool cards and the ask-user transcript card.

Every glassed surface carries the full recipe — never translucency without
frost. Reading surfaces — dialogs, the settings UI, menus, tooltips, toasts,
hover fills and every accent (the send button stays blue) — keep their
official opaque paints so nothing legible turns washy (the one documented
exception: the turn rail's hover preview, which is rail chrome over the art
and joins the glass sheet). The blur radius is driven by the glass-blur
slider; `panelOpacity` at 100% restores the official paints on the
whitelisted list too.

## Conversation timeline

The timeline is registered into the `conversation.input.dock` slot
(per-session lifecycle). Detection is a capability check on the slot props
rather than a version compare: the official rail is rendered from the very
index `ui-chat` publishes as a session hook
(`useChat(s => s.navigation.items())`, dsh >= 0.1.2), so the presence of that
hook *is* the presence of the official rail — and it survives pre-releases,
forks and deployments that mount a different conversation target.

With the hook the plugin renders nothing and intercepts clicks on the
official rail's **loaded** marks in the **capture** phase (React 18
dispatches `onClick` from the root container during the bubble phase, so a
capture listener on the rail runs first and `stopImmediatePropagation()`
keeps the stock handler from ever firing) — resolving the click index
against the merged ladder the kernel actually renders (`turnOutline` outline
+ loaded window, mirroring `mergeTurnRailItems` in ui-chat), with marks
outside the loaded window (no anchor key) left to the kernel's own
load-through jump — and while one of those kernel jumps is still paging (a
mark pulses `aria-busy`) the plugin stands down entirely, because the
kernel's loaded branch cancels its own pending jump before landing and an
interception would bypass that cancellation.

The official hover preview joins the glass sheet under the wallpaper gate
(same explicit fill recipe as the composer card), and the tick column
carries the DeepSeek-web edge dissolve (paint layer only, hit-testing
untouched). The rail's active-mark state stays the kernel's own — the glide
scrolls the real scrollport, so the stock scroll handler keeps updating it
and the persisted scroll position. The bottom-follow state is detached one
frame before the glide (streaming growth / turn-end re-renders cannot yank
it back to the floor). Toggle it off with the timeline switch in the row.

Two rail generations are handled by capability, never by version compare:
the frame-style rail (dsh 0.1.2-rc.1 … 0.1.6), whose marks are mapped by
geometry over the metrics it publishes inline, and the virtualized rail
(dsh 0.1.7+), whose rendered marks carry their own ladder index and which
mounts only a window of them at a time. Supported baseline: dsh >=
`0.1.2-rc.1`; older dsh (0.1.2-alpha.x and 0.1.1-rc.2 or earlier) installs
an older plugin release (see Version compatibility in the README).

## Third-party glass registry

The registry (`src/client/glass-registry.ts`) publishes its bridge on client
apply — before any repaint can race it: `window.__DSH_BACKGROUND_GLASS__`
global + the `dsh-background-glass:ready` event. `register({ plugin,
selectors, mode })` is idempotent per (plugin, mode, selector) triple and
synthesizes explicit `body[data-dsh-bg-glass]`-gated recipe rules into a
dedicated `<style data-plugin-css>` tag: *token* mode adds the missing sheen
+ blur chain when the panel already fills with an overridden `--dsw-*`
token, *fill* mode takes the fill over as well. Selectors are structurally
validated first (no `{ } ; @ < > ,`, no backslashes, 500-char cap) with
per-selector warn-and-drop that never blocks valid siblings; disposing the
client fiber retracts the whole bridge (stylesheet, entries, window key).
Consumers take zero dependencies and degrade gracefully when this plugin is
absent. Contract docs in [GLASS_API.md](GLASS_API.md) /
[GLASS_API.zh.md](GLASS_API.zh.md); behavior locked by
`tests/glass-registry.spec.ts`.

## Repository layout

```
deepseek-harness-background/          # the plugin repo (package name stays the npm-style id)
├── package.json          # dsh.bundle.patch + dsh.client.inject declarations
├── cordis.patch.yml      # inserts the deepseek-harness-background row into the web roster
├── tsdown.config.ts      # official clientBundle preset
├── src/
│   ├── index.ts          # host half: settings namespace + API routes
│   ├── routes.ts         # /api/bg-wallpaper/{settings,upload,image/<id>}
│   ├── migrate.ts        # one-shot adoption of a pre-0.1.7 settings section
│   ├── schema.ts         # host-side schemastery schema (+ the volatile Config)
│   ├── settings.ts       # constants/types shared with the client
│   ├── harness-home.ts   # $DSH_HOME / ~/.dsh resolution
│   └── client/
│       ├── index.ts          # painter lifecycle + settings row registration
│       ├── backdrop.ts       # wallpaper layers + scrim + glass surface + preview vars
│       ├── background-css.ts # injected stylesheet (layers, glass, light/dark swap + scrim, variables)
│       ├── glass-registry.ts # third-party glass registry (window bridge + gated rule synthesis)
│       ├── timeline/
│       │   ├── index.tsx            # dock entry: official-rail capability probe + re-exports
│       │   ├── official-enhance.tsx # dsh>=0.1.2-rc.1: smooth-jump interception for loaded marks
│       │   ├── jump.ts              # shared jump engine (paging + glide)
│       │   ├── rail-pointer.ts      # rail tick resolution (data-index / frame geometry) & full-ladder merge
│       │   └── types.ts             # shared shapes
│       ├── SettingsRow.tsx   # the General-settings row (preview surface + stepped sliders)
│       ├── SettingsRow.module.css # row styles (official tokens)
│       ├── settings-client.ts# fetch transport (read/write/upload)
│       └── locales.ts        # zh/en copy
└── tests/                  # schema, routes, apply (painter), settings-row contracts
```
