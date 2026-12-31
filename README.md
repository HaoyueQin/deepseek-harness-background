<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/banner-dark.svg">
    <img src="docs/banner.svg" alt="DeepSeek Harness Background" width="720">
  </picture>
</p>

# DeepSeek Harness Background

[![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin)
[![GitHub stars](https://img.shields.io/github/stars/HaoyueQin/deepseek-harness-background?style=flat-square&logo=github)](https://github.com/HaoyueQin/deepseek-harness-background/stargazers)
[![GitHub release](https://img.shields.io/github/v/release/HaoyueQin/deepseek-harness-background?style=flat-square&logo=github)](https://github.com/HaoyueQin/deepseek-harness-background/releases)
[![npm version](https://img.shields.io/npm/v/deepseek-harness-background?style=flat-square&logo=npm&label=npm)](https://www.npmjs.com/package/deepseek-harness-background)
[![npm downloads](https://img.shields.io/npm/dt/deepseek-harness-background?style=flat-square&logo=npm)](https://www.npmjs.com/package/deepseek-harness-background)
[![CI](https://img.shields.io/github/actions/workflow/status/HaoyueQin/deepseek-harness-background/ci.yml?style=flat-square&logo=githubactions&logoColor=white)](https://github.com/HaoyueQin/deepseek-harness-background/actions)
[![GitHub issues](https://img.shields.io/github/issues/HaoyueQin/deepseek-harness-background?style=flat-square&logo=github)](https://github.com/HaoyueQin/deepseek-harness-background/issues)
[![GitHub last commit](https://img.shields.io/github/last-commit/HaoyueQin/deepseek-harness-background?style=flat-square&logo=github)](https://github.com/HaoyueQin/deepseek-harness-background/commits)
[![Commit activity](https://img.shields.io/github/commit-activity/t/HaoyueQin/deepseek-harness-background?style=flat-square&logo=github)](https://github.com/HaoyueQin/deepseek-harness-background/graphs/commit-activity)
[![Top language](https://img.shields.io/github/languages/top/HaoyueQin/deepseek-harness-background?style=flat-square&logo=typescript)](https://github.com/HaoyueQin/deepseek-harness-background)
[![Repo size](https://img.shields.io/github/repo-size/HaoyueQin/deepseek-harness-background?style=flat-square&logo=github)](https://github.com/HaoyueQin/deepseek-harness-background)
[![License](https://img.shields.io/github/license/HaoyueQin/deepseek-harness-background?style=flat-square)](LICENSE)

[English](README.md) | [中文](README.zh.md)

A custom **background image plugin** for the DeepSeek Harness Web GUI (`dsh web`): upload a local picture or paste an image URL, with **separate wallpapers for light and dark mode** that swap automatically with the theme, plus adjustable **opacity**, **readability scrim**, **panel transparency** and **frosted-glass blur** — live-previewed inside the settings panel and committed on release.

The look (fixed wallpaper layer + theme-aware scrim + translucent glass panels driven by `--dsw-*` design tokens) is modeled on the community `dsh-wallpaper-engine` implementation.

<p align="center">
  <img src="docs/demo.svg" alt="demo: upload a wallpaper, the whole app turns to frosted glass, then jump between turns on the timeline">
</p>

## Screenshots

| Light mode | Dark mode |
| --- | --- |
| <img src="docs/images/home.jpg" alt="Light-mode wallpaper on the home screen" width="640"> | <img src="docs/images/home-dark.jpg" alt="Dark-mode wallpaper on the home screen" width="640"> |
| **Settings (light / dark slots)** | **Conversation** |
| <img src="docs/images/settings.jpg" alt="Background settings row with light and dark scheme slots" width="640"> | <img src="docs/images/conversation.jpg" alt="Custom background behind the conversation" width="640"> |

## Features

- **Separate light & dark wallpapers** — each scheme has its own slot (local upload or URL) and swaps automatically when the app theme changes; a scheme with no image of its own falls back to the other one, so single-image setups keep working.
- **Theme-aware scrim** — a white veil in light mode and a black veil in dark mode, swapped atomically with the wallpaper; if the dark image fails to load, the backdrop falls back to the light art under the dark veil.
- **Local upload & URL** — JPG / PNG / WebP / GIF stored under the harness home and served same-origin (declared MIME, detected signature and extension must agree), or any `http(s)` image link.
- **Live preview & framing** — the preview card renders the selected slot's image, scrim and glass bubble at the live window ratio; under `cover` it is a pan surface (drag, arrow keys, double-click or the recenter chip).
- **Stepped sliders** — opacity, scrim, panel opacity, glass blur and wallpaper blur snap in **5%** / 1–2px steps and **commit on release** (one write per gesture).
- **Frosted glass (whitelisted)** — only small floating surfaces (composer, bubbles, code/tool cards, task strips, chrome buttons…) turn into translucent glass; dialogs, menus, settings and other reading surfaces keep their official opaque paints.
- **Conversation timeline enhancement** — keeps the official turn rail and adds smooth jumps for loaded turns (switchable in the row).
- **Persistence & clean teardown** — stored in the official settings document across restarts; per-slot clear or clear-all, superseded uploads are pruned automatically, and disabling or uninstalling restores the original background.

See [Architecture & internals](docs/ARCHITECTURE.md) for the full frosted-glass whitelist, the CSS swap and timeline internals.

## Version compatibility

| Plugin release | Supported dsh versions |
| --- | --- |
| **0.7.1** | **dsh 0.1.2-rc.1 and 0.1.3-alpha.x (verified on alpha.2), plus 0.1.5-alpha.1/alpha.2/rc.1/rc.2 (verified on rc.2), 0.1.6-alpha.1/alpha.2, 0.1.7-alpha.1/alpha.2/rc.1/rc.2 (verified on rc.2), 0.2.0-rc.1 (verified on rc.1), 0.2.0-rc.2 (verified on rc.2), 0.3.0-rc.5 (verified on rc.5) and 0.4.0-rc.2 (verified on rc.2)** |
| 0.7.0 | dsh 0.1.2-rc.1 and 0.1.3-alpha.x, plus 0.1.5-alpha.1/alpha.2/rc.1/rc.2 and 0.1.6-alpha.1/alpha.2, 0.1.7-alpha.1/alpha.2/rc.1/rc.2 and 0.2.0-rc.1/rc.2, 0.3.0-rc.5 |
| 0.6.1 | dsh 0.1.2-rc.1 and 0.1.3-alpha.x, plus 0.1.5-alpha.1/alpha.2/rc.1/rc.2 and 0.1.6-alpha.1/alpha.2, 0.1.7-alpha.1/alpha.2/rc.1/rc.2 and 0.2.0-rc.1/rc.2 |
| 0.6.0 | dsh 0.1.2-rc.1 and 0.1.3-alpha.x, plus 0.1.5-alpha.1/alpha.2/rc.1/rc.2 and 0.1.6-alpha.1/alpha.2, 0.1.7-alpha.1/alpha.2/rc.1/rc.2 and 0.2.0-rc.1 |
| 0.5.6 | dsh 0.1.2-rc.1 and 0.1.3-alpha.x, plus 0.1.5-alpha.1/alpha.2/rc.1/rc.2 and 0.1.6-alpha.1/alpha.2, 0.1.7-alpha.1/alpha.2/rc.1/rc.2 |
| 0.5.5 | dsh 0.1.2-rc.1 and 0.1.3-alpha.x, plus 0.1.5-alpha.1/alpha.2/rc.1/rc.2 and 0.1.6-alpha.1/alpha.2, 0.1.7-alpha.1 |
| 0.5.3 – 0.5.4 | dsh 0.1.2-rc.1 and 0.1.3-alpha.x, plus 0.1.5-alpha.1/alpha.2/rc.1/rc.2 and 0.1.6-alpha.1/alpha.2 |
| 0.5.2 | dsh 0.1.1-rc.2 and 0.1.2-alpha.1 ~ alpha.5 |

⚠️ **On older dsh (0.1.1-rc.2, 0.1.2-alpha.x or earlier) install an older plugin release** (`dsh plugin --profile web add deepseek-harness-background@0.5.2`); this plugin no longer adapts to the pre-rc.1 kernels.

## Install

The plugin is a standard out-of-tree dsh bundle, published on npm:

```sh
dsh plugin --profile web add deepseek-harness-background
```

From a local checkout or git:

```sh
dsh plugin --profile web add /path/to/deepseek-harness-background
dsh plugin --profile web add github:<you>/deepseek-harness-background#<commit>
```

Restart to load it:

```sh
dsh --profile web
```

## Usage

1. Start the Web UI (`dsh --profile web`) and open it in a browser.
2. Open **Settings** → **General** → the **Custom Background** row (same area as the Appearance row).
3. Pick the **Light mode** or **Dark mode** slot, then **upload** an image or **paste a URL** and apply — the backdrop and the preview card update immediately.
4. Tune the controls — sliders snap in steps and **commit on release**:

| Control | Meaning |
| --- | --- |
| 不透明度 / Opacity | `0..100%` image opacity (5% steps). |
| 遮罩 / Scrim | `0..95%` readability veil over the image (5% steps); white in light mode, black in dark mode. |
| 面板不透明度 / Panel opacity | `0..100%` surface transparency (5% steps); `100%` keeps the official opaque panels. |
| 毛玻璃模糊 / Glass blur | `0..40px` `backdrop-filter` blur (1px steps). |
| 壁纸模糊 / Wallpaper blur | `0..60px` blur of the wallpaper itself (2px steps). |
| 填充方式 / Fit | `cover` (pan the crop in the preview) or `contain`. |
| 会话时间线 / Timeline | on/off switch for the timeline enhancement (default on). |

5. **Clear light image** / **Clear dark image** removes the selected slot's image (the other slot stays); **Clear all backgrounds** removes both and restores the stock look.

## Documentation

| Doc | What it covers |
| --- | --- |
| [Architecture & internals](docs/ARCHITECTURE.md) | Settings row, wallpaper layers and the CSS swap, host routes and upload pruning, frosted-glass whitelist, timeline internals, repo layout |
| [Third-party glass API](docs/GLASS_API.md) | Registering a plugin's own panels into the glass system |

## Development

```sh
pnpm install          # first time; runs prepare (build)
pnpm run typecheck    # tsc
pnpm test             # vitest contract tests
pnpm run build        # tsdown: lib/index.js (host) + lib/client.js (browser bundle)
```

See [Architecture & internals](docs/ARCHITECTURE.md#repository-layout) for the source layout.

## Activity

[![HaoyueQin/deepseek-harness-background GitStock K-Line Chart](https://gitstock.org/HaoyueQin/deepseek-harness-background/stock.svg)](https://gitstock.org/HaoyueQin/deepseek-harness-background)

## License

MIT
