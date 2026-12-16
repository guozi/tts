# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概览

VoiceCraft：部署在 Cloudflare Workers 上的 TTS（Microsoft Edge TTS）+ STT（硅基流动 SiliconFlow）服务，带 Web 前端。线上实例：https://tts.wangwangit.com

无运行时依赖、无构建步骤。`package.json` 只有 scripts。

## 常用命令

```bash
npx wrangler dev          # 本地运行（http://localhost:8787），改动自动热重载
npx wrangler deploy       # 部署（--env staging / --env production 见 wrangler.toml）
npm test                  # node --test，运行 test/ 下全部单元测试
node --test test/tts.test.js --test-name-pattern="escapeXml"   # 运行单个测试
```

单元测试只覆盖 `src/tts.js` 中的纯函数。接口行为需在 `wrangler dev` 下用 curl 手动验证：

```bash
curl -X POST http://localhost:8787/v1/audio/speech -H "Content-Type: application/json" \
  -d '{"input":"你好","voice":"zh-CN-XiaoxiaoNeural"}' --output out.mp3
curl -X POST http://localhost:8787/v1/audio/transcriptions -F "file=@out.mp3"
```

## 架构

`wrangler.toml` 中 `[assets] directory = "./public"`：请求路径命中 `public/` 下的文件时由 Workers Assets 直接返回（包括 `/` → `index.html`），否则才进入 Worker（`main = "src/index.js"`）。因此 Worker 只处理 `/v1/*`。

### 后端 `src/`

- `index.js` — 路由：`POST /v1/audio/speech`（JSON 带 `ssml` 字段走 `validateSsml()` + `synthesizeSsml()`；否则走 `synthesize()`；`multipart/form-data` 走 `upload.js`），`/v1/audio/transcriptions`，OPTIONS 预检，其余 404。
- `tts.js` — 核心合成链：`toProsody()` 把 OpenAI 风格的 speed/pitch/volume 转成 SSML 的 `+N%`/`+NHz`；`getVoice()` 文本 ≤300 字符直接请求；否则按 `chunkSizeFor()`（约 8 段，每段 300–1500 字）用 `optimizedTextSplit()` 切块（上限 40 块，受 CloudFlare 子请求数限制），`synthesizeAll()` 以最多 8 个并发合成，第一段完成后即以 `ReadableStream` 按顺序流式返回 MP3（第一段失败仍返回 JSON 错误，后续失败则中断响应流）。Edge TTS 合成耗时约与单段长度成正比，所以提高并发度是长文本提速的关键；`getAudioChunk()` → `requestAudio()` 带重试；`getSsml()` 的 `xml:lang` 取自语音名前缀。超长单句（如无中文标点的英文）优先在空白/标点处断开。
- `markers.js` — 文本内联指令（`[pause:500ms]`、`[emphasis]…[/emphasis]`、`[rate:slow]…[/rate]` 等）→ SSML。`renderMarkers()` 在 `getSsml()` 中替代纯 `escapeXmlText()`：指令外的文本仍被转义，指令参数经白名单正则校验，非法/未闭合/交叉嵌套的标记按原文保留。`splitSentences()` 保证分块不会切开成对指令内部。
- `edge-auth.js` — 通过 `dev.microsofttranslator.com` 获取 Edge TTS endpoint/token（模拟 MSTranslatorAndroidApp 的 HMAC 签名），缓存于模块级 `tokenInfo`（仅 isolate 级）。
- `transcription.js` — 转发到 SiliconFlow（模型 `FunAudioLLM/SenseVoiceSmall`）；用户未传 `token` 时用代码内置默认 token（有意保留）。
- `http.js` — `makeCORSHeaders()`、`jsonError()`。所有错误返回 OpenAI 风格 `{ error: { message, type, param, code } }` 并带 CORS 头。

### 前端 `public/`

原生 ES modules，无框架、无打包。`js/main.js` 是入口，负责组装各模块：

- `i18n.js` — 8 种语言（zh/en/ja/ko/es/fr/de/ru）的完整翻译表 + `t(key, vars)`。HTML 用 `data-i18n` / `data-i18n-placeholder` / `data-i18n-label`（aria-label）/ `data-i18n-alt` 绑定；动态内容通过 `onLangChange()` 重新渲染。**新增文案必须在 8 种语言中补齐同名 key。**
- `options.js` — 114 个语音（按语言分组）、语速/音调滑块范围与预设、风格列表，以及与后端一致的限制常量（`estimateChunks()` 镜像后端分段规则、40 块上限、SSML 8KB、txt 500KB、音频 10MB）。改后端限制时需同步此处。
- `markers.js`（前端）— 指令速查卡 `<dialog>`，点击示例插入光标处；与后端 `src/markers.js` 支持的语法需保持一致。
- `tts.js` / `transcription.js` — 两个面板的控制器；`player.js` 是波形播放器，`playStream()` 用 MediaSource 边下载边播放（不支持 MSE 的浏览器回退为下载完再播），完成后 `finishStream()` 解码绘制真实波形；`ui.js` 是 toast、文件拖拽、主题等通用工具；`api.js` 封装 fetch。
- 主题：CSS 变量定义在 `:root`，深色模式通过 `prefers-color-scheme` + `[data-theme]` 覆盖。新增颜色需同时在三处（浅色、系统深色、手动深色）定义。

## 约定

- 后端注释、日志、错误信息以中文为主；前端代码注释用英文。
- 后端的错误 message 是 API 契约的一部分（前端 `describeError()` 依赖其中的关键词，如 "频率"、"Too many subrequests"），修改时注意兼容。
