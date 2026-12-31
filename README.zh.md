<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/banner-zh-dark.svg">
    <img src="docs/banner-zh.svg" alt="DeepSeek Harness Background" width="720">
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

[English](README.md) | 中文

一个 **DeepSeek Harness Web GUI**（`dsh web`）的**自定义背景图片插件**：上传一张本地图片或粘贴一个图片链接，**浅色与深色主题可各用一张壁纸**并随主题自动切换，还可调节**不透明度**、**可读性遮罩**、**面板透明**与**毛玻璃模糊** —— 全部在设置面板内实时预览、松手自动保存。

外观（固定壁纸层 + 主题自适应遮罩 + 由 `--dsw-*` 设计 token 驱动的半透明玻璃面板）借鉴了社区 `dsh-wallpaper-engine` 的实现。

<p align="center">
  <img src="docs/demo-zh.svg" alt="演示：上传壁纸后全站变毛玻璃，并在会话时间线的轮次之间平滑跳转">
</p>

## 截图

| 浅色模式 | 深色模式 |
| --- | --- |
| <img src="docs/images/home.jpg" alt="浅色模式下的首页壁纸" width="640"> | <img src="docs/images/home-dark.jpg" alt="深色模式下的首页壁纸" width="640"> |
| **设置面板（浅色 / 深色槽位）** | **会话界面** |
| <img src="docs/images/settings.jpg" alt="带浅色与深色槽位的背景设置行" width="640"> | <img src="docs/images/conversation.jpg" alt="会话背后的自定义背景" width="640"> |

## 功能

- **浅色 / 深色独立壁纸** —— 两个主题各有自己的槽位（本地上传或 URL），应用切换主题时自动换图；没有自己图片的槽位会沿用另一张，单图配置继续有效。
- **主题自适应遮罩** —— 浅色主题白纱、深色主题黑纱，与壁纸在同一次样式计算中切换；深色图源加载失败时回退为浅色图配深色黑纱。
- **本地上传与 URL** —— JPG / PNG / WebP / GIF 存入 harness home 并经同源路由提供（声明的 MIME、文件签名与扩展名须一致），或任意 `http(s)` 图片链接。
- **实时预览与取景** —— 预览卡按当前窗口比例渲染选中槽位的图片、遮罩与毛玻璃气泡（在浅色界面里编辑深色槽位也能看到深色那张的效果）；`cover` 下可拖动取景（方向键微调，双击或「重置位置」回中）。
- **阻尼滑块** —— 不透明度、遮罩、面板不透明度、毛玻璃模糊、壁纸模糊按 **5%** / 1–2px 步进吸附，**松手才保存**（每次手势一次写入）。
- **毛玻璃（白名单制）** —— 只有悬浮的小卡片/按钮（输入框、气泡、代码与工具卡、任务条、铬件按钮…）变成半透明玻璃；对话框、菜单、设置等阅读型表面保持官方不透明样式。
- **会话时间线增强** —— 复用官方导航轨，为已加载轮次提供平滑跳转（设置行内可开关）。
- **持久化与干净卸载** —— 写入官方设置文档跨重启保留；支持按槽位清除或全部清除，被替换的上传自动回收，关闭或卸载后恢复原背景。

完整的毛玻璃白名单、CSS 切换与时间线实现细节见 [架构与原理](docs/ARCHITECTURE.zh.md)。

## 版本兼容

| 本插件版本 | 支持的 dsh 版本 |
| --- | --- |
| **0.7.1** | **dsh 0.1.2-rc.1 与 0.1.3-alpha.x（已在 alpha.2 验证），另支持 0.1.5-alpha.1 / alpha.2 / rc.1 / rc.2（已在 rc.2 验证）、0.1.6-alpha.1 / alpha.2、0.1.7-alpha.1 / alpha.2 / rc.1 / rc.2（已在 rc.2 验证）、0.2.0-rc.1（已在 rc.1 验证）、0.2.0-rc.2（已在 rc.2 验证）、0.3.0-rc.5（已在 rc.5 验证）与 0.4.0-rc.2（已在 rc.2 验证）** |
| 0.7.0 | dsh 0.1.2-rc.1 与 0.1.3-alpha.x，另支持 0.1.5-alpha.1 / alpha.2 / rc.1 / rc.2 与 0.1.6-alpha.1 / alpha.2、0.1.7-alpha.1 / alpha.2 / rc.1 / rc.2 与 0.2.0-rc.1/rc.2、0.3.0-rc.5 |
| 0.6.1 | dsh 0.1.2-rc.1 与 0.1.3-alpha.x，另支持 0.1.5-alpha.1 / alpha.2 / rc.1 / rc.2 与 0.1.6-alpha.1 / alpha.2、0.1.7-alpha.1 / alpha.2 / rc.1 / rc.2 与 0.2.0-rc.1/rc.2 |
| 0.6.0 | dsh 0.1.2-rc.1 与 0.1.3-alpha.x，另支持 0.1.5-alpha.1 / alpha.2 / rc.1 / rc.2 与 0.1.6-alpha.1 / alpha.2、0.1.7-alpha.1 / alpha.2 / rc.1 / rc.2 与 0.2.0-rc.1 |
| 0.5.6 | dsh 0.1.2-rc.1 与 0.1.3-alpha.x，另支持 0.1.5-alpha.1 / alpha.2 / rc.1 / rc.2 与 0.1.6-alpha.1 / alpha.2、0.1.7-alpha.1 / alpha.2 / rc.1 / rc.2 |
| 0.5.5 | dsh 0.1.2-rc.1 与 0.1.3-alpha.x，另支持 0.1.5-alpha.1 / alpha.2 / rc.1 / rc.2 与 0.1.6-alpha.1 / alpha.2、0.1.7-alpha.1 |
| 0.5.3 – 0.5.4 | dsh 0.1.2-rc.1 与 0.1.3-alpha.x，另支持 0.1.5-alpha.1 / alpha.2 / rc.1 / rc.2 与 0.1.6-alpha.1 / alpha.2 |
| 0.5.2 | dsh 0.1.1-rc.2 与 0.1.2-alpha.1 ~ alpha.5 |

⚠️ **使用旧版 dsh（0.1.1-rc.2、0.1.2-alpha.x 或更早）请安装本插件的旧版本**（`dsh plugin --profile web add deepseek-harness-background@0.5.2`），本插件已停止对旧内核的适配。

## 安装

这是一个标准的 out-of-tree dsh bundle，已发布到 npm：

```sh
dsh plugin --profile web add deepseek-harness-background
```

从本地 checkout 或 git 安装：

```sh
dsh plugin --profile web add /path/to/deepseek-harness-background
dsh plugin --profile web add github:<you>/deepseek-harness-background#<commit>
```

安装后重启：

```sh
dsh --profile web
```

## 使用

1. 启动 Web UI（`dsh --profile web`）并在浏览器打开。
2. 打开 **设置** → **通用** → 找到 **自定义背景** 一行（与「外观」行同一区域）。
3. 选择 **浅色模式** 或 **深色模式** 槽位，**上传**图片或**粘贴 URL** 并应用 —— 背景与预览卡立即更新。
4. 调整控件，滑块均为阻尼步进、**松手才保存**：

| 控件 | 说明 |
| --- | --- |
| 不透明度 | `0..100%` 图片不透明度（5% 步进）。 |
| 遮罩 | `0..95%` 图片上方的可读性纱帘（5% 步进），浅色主题白色、深色主题黑色。 |
| 面板不透明度 | `0..100%` 表面透明程度（5% 步进）；为 `100%` 时官方面板保持不透明。 |
| 毛玻璃模糊 | `0..40px` 半透明表面上的 `backdrop-filter` 模糊（1px 步进）。 |
| 壁纸模糊 | `0..60px` 壁纸图片本身的模糊（2px 步进）。 |
| 填充方式 | `cover`（铺满，可在预览卡内拖动取景）或 `contain`（完整）。 |
| 会话时间线 | 会话时间线增强的开关（默认开启）。 |

5. **清除浅色图** / **清除深色图** 只移除当前槽位的图片（另一槽位保留）；**清除全部背景** 移除两张并恢复默认外观。

## 文档

| 文档 | 内容 |
| --- | --- |
| [架构与原理](docs/ARCHITECTURE.zh.md) | 设置行、壁纸层与 CSS 切换、host 路由与上传回收、毛玻璃白名单、时间线实现、源码目录 |
| [第三方毛玻璃接口](docs/GLASS_API.zh.md) | 把插件自己的面板接入毛玻璃系统 |

## 开发

```sh
pnpm install          # 首次；会运行 prepare（构建）
pnpm run typecheck    # tsc
pnpm test             # vitest 契约测试
pnpm run build        # tsdown：lib/index.js（host）+ lib/client.js（浏览器 bundle）
```

源码目录结构见 [架构与原理](docs/ARCHITECTURE.zh.md#源码目录)。

## Activity

[![HaoyueQin/deepseek-harness-background GitStock K-Line Chart](https://gitstock.org/HaoyueQin/deepseek-harness-background/stock.svg)](https://gitstock.org/HaoyueQin/deepseek-harness-background)

## License

MIT
