# 架构与原理

[English](ARCHITECTURE.md) | 中文

[README](../README.zh.md) 背后的技术细节：设置行、壁纸图层、host 路由、毛玻璃、
会话时间线与第三方玻璃注册表如何工作。

## 设置行与预览

**设置行**位于官方「通用」设置分区的 `settings.general.item` 槽中，紧挨「外观」
行。控件样式全部使用 `--dsw-alias-*` 设计 token（按钮 / 胶囊 / 分段控件 / 滑块
轨道与官方 chrome 一致），滑块为原生 `input[type=range]` 的 5% / 1–2px 步进 +
松手提交。预览卡的尺寸按当前窗口视口比例计算（超过高度上限时整体等比缩小并在
面板内居中），壁纸的取景位置以归一化 `0..1` 偏移存盘并映射到 `object-position`
（percent 语义即"图片 p% 点对齐容器 p% 点"），因此换窗口尺寸或换图片都不需要重新
换算。

设置行一次编辑两个来源槽位之一（来源控件上方的浅色 / 深色分段胶囊，默认指向
应用当前主题；在用户未手动选过槽位且 URL 输入框没有未保存草稿时跟随主题切换）。
预览卡渲染**选中槽位**的图片与纱帘（卡片上带 `data-scheme`），因此在浅色模式下
编辑深色槽时，预览卡展示的就是深色模式将绘制的画面。按槽位清除只移除该槽位的
来源；底部「清除全部背景」移除两个槽位并停用该配置段。两个槽位共享效果调节项
（不透明度、遮罩、面板不透明度、毛玻璃模糊、壁纸模糊、填充方式、取景）。

## 壁纸层与明暗双槽切换

每个主题在配置段中拥有独立的来源对：浅色为 `uploadId` / `url`，深色为
`darkUploadId` / `darkSchemeUrl`。同一来源对内至多设置一个来源（由 host 路由在
合并后的配置段上校验）。没有自己图片的槽位会双向回退到另一个槽位的图片，因此
单图配置在两种主题下绘制同一张图，仅有深色图的配置在浅色模式下也仍有背景。

背景以 `body` 上一张固定的 `z-index:-2` 壁纸层 + `z-index:-1` 遮罩绘制，由
`data-dsh-bg` 属性开关；遮罩浅色主题为白纱、深色主题为黑纱。换图是纯 CSS 的：
两个槽位各保留一个常驻的 `<img>` 元素（`data-scheme="light"|"dark"`），由 body
上的主题属性（`data-ds-dark-theme`）通过 `visibility`（而非 `display`，使隐藏
帧保持已解码待命）决定显示哪一个。

深色那组还要求深色图层自身的帧**已解码完成**：`data-dsh-bg-darkready` 由
`decode()` 与元素的 `load` 事件上报，并按图层当前 `src` 校验，忽略过期图源的回调。
黑色纱帘在同一份样式表中挂在同一个判断条件上，因此主题切换会在同一次样式计算中
同时重绘纱帘与图片；深色大图加载慢只会推迟切换，不会出现半切换。若深色图源彻底
加载失败（`error` —— 404 或网络错误，而非只是加载慢），则设置
`data-dsh-bg-darkfailed`：背景不再维持白纱，而是回退为浅色图配深色黑纱，保证
深色主题的浅色文字可读；更换深色图源后立即清除该回退并回到正常就绪门控。

每次 `apply()` 都会预热两个常驻图层的浏览器解码器（`decode()`，尽力而为）。
毛玻璃表面 token 由 JS `MutationObserver` 监听 `data-ds-dark-theme` 写入（按主题
分别计算）；换图本身不需要任何 observer。

## Host 路由与上传

插件自有的 host 路由（`/api/bg-wallpaper/*`：`settings`、`upload`、
`image/<id>`）负责读写设置与提供上传图片，带同源校验、大小上限、MIME/签名校验与
路径穿越防护。使用自定义路由族，是因为 api-proxy 的 settings 白名单不向第三方
命名空间开放 settings RPC。

配置段写入以白名单合并（`pickKnown`：当前已知字段 + 本次提交字段）整段替换用户
层，而不是盲目 merge：设置层会在文档中保留未知 key，否则遗留字段（例如旧的
`lightUrl`/`darkUrl` 对）会永久残留。两对来源各自独立校验；深色来源对返回自己的
错误码（`invalid-dark-url`、`invalid-dark-upload-id`、
`mutually-exclusive-dark-source`），便于定位失败原因。

上传文件存放在 `$DSH_HOME/deepseek-harness-background/`（内容寻址 id）。保存
配置段时，只回收**新的配置段两个槽位都不再引用**的旧上传 id，因此切换图片或清除
不会堆积死文件，从浅色槽位搬到深色槽位的同一份文件也不会被误删。（例外：上传后
从未保存进设置——例如上传后立刻关闭标签页——会留下一个孤儿文件。）关闭 / 卸载后
不留残留。

设置持久化到官方设置文档：dsh ≤ 0.1.6 存于 `$DSH_HOME/settings.yaml` 的
`ui-background` 命名空间，dsh 0.1.7 起存于当前 profile patch 中本插件的 entry
（旧版 dsh 写下的段会一次性迁移过来，并在设置行给出提示）。

## 毛玻璃：白名单与显式规则

毛玻璃为白名单制，而非一刀切。只有以小卡片/小按钮形态悬浮在壁纸上的表面才会变成
半透明玻璃（顶部白色高光渐变 + `backdrop-filter`）：输入框卡片与消息气泡、代码块
/ 终端 / diff / 工具 IO 卡 / 技能与 MCP 调用卡与行内代码、agent 任务条及其接管
面板（审批 / 提问 / 计划评审）、三个铬件按钮（新会话、输入框加号、回到底部）、
插件页的「已安装 / 发现」分段切换器、「加载更早」历史按钮、标题栏展开的子代理
列表面板、侧栏构建徽标、回合交付物卡片、停靠统计对话框、账户通知、白名单遗漏的
转录工具卡，以及首页右上角的「预览版」徽标。

实现分两层：绘制层覆盖白名单表面的 `--dsw-*` token（`--dsw-specific-input-major`、
`--dsw-specific-bubble`、`--dsw-alias-markdown-code-block`、
`--dsw-alias-markdown-code-block-banner`、`--dsw-alias-markdown-inline-code`、
`--dsw-specific-tip`）；对于官方填充不经由这些 token 的表面，由
`data-dsh-bg-glass` 门控的显式规则补齐整套配方（填充 + 高光 + 模糊滤镜链）：三个
chrome 按钮、插件页分段切换器（轨道 + 滑动指示器）、「加载更早」历史按钮、
composer 坞列家族（TodoPanel / GoalBar / QueueDock 及其接管面板）、子代理列表
弹出层、首页「预览版」徽标、侧栏构建徽章、变更文件卡及其悬浮预览、交付文件卡、
停靠统计对话框、侧栏通知卡、时间线悬浮预览、present / schedule_create /
turn-trigger 工具卡与提问转录卡。

每块玻璃面都带完整配方——绝无"只透明不磨砂"的残缺面。阅读型表面——对话框、设置
界面、菜单、Tooltip、Toast、悬停填充与所有强调色（发送键保持品牌蓝）——一律保留
**官方不透明样式**，保证可读性（唯一例外：时间线导航轨的悬浮预览卡，它是画在壁纸
上的导航铬件，加入玻璃配方）。模糊半径由「毛玻璃模糊」滑块驱动；「面板不透明度」
调至 100% 时白名单表面也恢复官方原样。

## 会话时间线

时间线注册进 `conversation.input.dock` 槽位（绑定每会话生命周期）。判定是对槽位
props 的能力探测，而不是比较版本号：官方导航轨正是由 `ui-chat` 以会话 hook 形式
发布的同一份索引渲染的（`useChat(s => s.navigation.items())`，dsh ≥ 0.1.2），
所以这个 hook 存在**就是**官方导航轨存在 —— 而且它能扛住预发布版、fork 以及挂载了
其它会话目标的部署。

hook 存在时插件什么都不渲染，只在**捕获阶段**拦截官方导航轨**已加载刻度**的点击
（React 18 在冒泡阶段由根容器派发 `onClick`，所以导航轨上的捕获监听先执行，
`stopImmediatePropagation()` 让官方处理器根本收不到事件）——点击索引按内核实际
渲染的合并阶梯解析（`turnOutline` 大纲 + 已加载窗口，与 `ui-chat` 的
`mergeTurnRailItems` 同构），已加载窗口之外（无锚键）的刻度交给内核自己的穿越
加载跳转——且当内核跳转仍在翻页（标记以 `aria-busy` 脉冲）时插件整体让位：内核的
已加载分支落点前会先取消自己的在途跳转，拦截会绕过这一取消。

官方导航轨的悬浮预览在壁纸门控下加入毛玻璃配方（与输入卡片同一显式填充配方），
刻度列带 DeepSeek 网页版式上下渐隐（仅绘制层，不影响命中测试）。导航轨的高亮
状态仍归内核自己维护——滑动走的是真实滚动容器，官方滚动处理会持续更新活动轮次与
持久化滚动位置；滑动前都会先解除宿主的底部跟随状态（流式增长、轮次结束重渲染都
不会把视图拽回底部）。用设置行里的时间线开关可关闭。

两代导航轨都按能力（而非版本号）识别：**框架式轨道**（dsh 0.1.2-rc.1 … 0.1.6）
把内联度量发布在 `<nav>` 上，刻度按几何换算；**虚拟化轨道**（dsh 0.1.7+）不发布
任何内联度量，且只挂载可见窗口的刻度，每个刻度自带阶梯下标。支持基线为 dsh ≥
`0.1.2-rc.1`；更旧的 dsh（0.1.2-alpha.x 与 0.1.1-rc.2 及更早）请安装本插件旧版本
（见 README「版本兼容」）。

## 第三方玻璃注册表

注册表（`src/client/glass-registry.ts`）在客户端 apply 时即发布桥接（早于任何
可能产生竞态的重绘）：`window.__DSH_BACKGROUND_GLASS__` 全局 +
`dsh-background-glass:ready` 事件。`register({ plugin, selectors, mode })` 按
(plugin, mode, selector) 三元组幂等登记，把 `body[data-dsh-bg-glass]` 门控的显式
配方规则合成进独立的 `<style data-plugin-css>` 标签：`token` 模式为已使用被覆盖
`--dsw-*` 填充的面板补齐高光 + 模糊链，`fill` 模式连填充一并接管。选择器先做结构
性校验（禁 `{ } ; @ < > ,` 与反斜杠、500 字符上限），违规条目逐条警告并丢弃、不
影响兄弟条目；fiber dispose 时整桥拆除（样式表、条目、window 键全清）。消费方
零依赖、未安装本插件时优雅降级。契约文档见 [GLASS_API.md](GLASS_API.md) /
[GLASS_API.zh.md](GLASS_API.zh.md)，行为由 `tests/glass-registry.spec.ts` 锁定。

## 源码目录

```
deepseek-harness-background/          # 插件仓库（包名保留 npm 风格 id）
├── package.json          # dsh.bundle.patch + dsh.client.inject 声明
├── cordis.patch.yml      # 向 web 插件名册插入 deepseek-harness-background 一行
├── tsdown.config.ts      # 官方 clientBundle 预设
├── src/
│   ├── index.ts          # host 半部：设置命名空间 + API 路由
│   ├── routes.ts         # /api/bg-wallpaper/{settings,upload,image/<id>}
│   ├── migrate.ts        # 一次性迁移 0.1.7 之前的设置段
│   ├── schema.ts         # host 侧 schemastery schema（含 volatile 的 Config）
│   ├── settings.ts       # 两端共享的常量/类型
│   ├── harness-home.ts   # $DSH_HOME / ~/.dsh 解析
│   └── client/
│       ├── index.ts          # painter 生命周期 + 设置行注册
│       ├── backdrop.ts       # 壁纸图层 + 遮罩 + 玻璃表面 + 预览变量
│       ├── background-css.ts # 注入的样式表（图层、玻璃、明暗切换与遮罩、变量）
│       ├── glass-registry.ts # 第三方毛玻璃注册表（window 桥 + 门控规则合成）
│       ├── timeline/
│       │   ├── index.tsx            # 停靠入口：官方轨能力探测与再导出
│       │   ├── official-enhance.tsx # dsh>=0.1.2-rc.1：已加载刻度平滑跳转拦截
│       │   ├── jump.ts              # 共享跳转引擎（翻页 + 滑动）
│       │   ├── rail-pointer.ts      # 刻度解析（data-index / 帧式几何）与全量阶梯合并
│       │   └── types.ts             # 共享类型契约
│       ├── SettingsRow.tsx   # 通用设置中的设置行（预览卡 + 阻尼滑块）
│       ├── SettingsRow.module.css # 设置行样式（官方 token）
│       ├── settings-client.ts# fetch 传输层（读/写/上传）
│       └── locales.ts        # 中/英文案
└── tests/                  # 契约测试（schema、routes、apply/painter、设置行、时间线）
```
