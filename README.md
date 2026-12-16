# VoiceCraft

基于 Cloudflare Workers 的语音处理服务：文字转语音（Microsoft Edge TTS）+ 语音转文字（硅基流动 SenseVoice），附带网页界面，API 兼容 OpenAI 格式。

在线使用：<https://tts.xuerk.com>

## 目录

- [功能](#功能)
- [快速开始](#快速开始)
- [API](#api)
  - [文字转语音](#文字转语音)
  - [文本指令](#文本指令)
  - [语音转文字](#语音转文字)
  - [错误格式](#错误格式)
- [项目结构](#项目结构)
- [限制与说明](#限制与说明)
- [许可证](#许可证)

## 功能

**文字转语音**

- 114 种语音，覆盖中、英、日、韩、法、德、西、俄 8 种语言
- 语速 0.25–3.0x、音调 -50~+50Hz 连续可调，11 种说话风格（风格仅对部分中文语音生效）
- 三种输入方式：手动输入、上传 txt 文件、直接提交 SSML
- 文本内联指令：在文本中插入 `[pause:500ms]`、`[emphasis]…[/emphasis]` 等控制停顿、重音、语速等
- 长文本自动分段并行合成，第一段完成即开始流式返回，网页端边下载边播放
- 输出 MP3，可在线播放（波形进度条）与下载

**语音转文字**

- 支持 mp3、wav、m4a、flac、aac、ogg、webm、amr、3gp，最大 10MB
- 可使用内置 Token 或自己的硅基流动 Token
- 转录结果可复制、编辑，或一键转为语音

**网页界面**

- 8 种界面语言，自动识别浏览器语言
- 浅色 / 深色主题，适配移动端，支持键盘操作

## 快速开始

需要 Node.js 18+。项目没有运行时依赖，也没有构建步骤。

```bash
# 本地开发，访问 http://localhost:8787
npx wrangler dev            # 或 npm run dev

# 运行单元测试
npm test

# 部署到 Cloudflare Workers（首次需 npx wrangler login）
npx wrangler deploy         # 或 npm run deploy
```

部署环境在 `wrangler.toml` 中定义，可用 `--env staging` / `--env production` 指定。

## API

以下示例使用生产域名 `https://tts.xuerk.com`，本地开发时替换为 `http://localhost:8787`。所有接口都支持 CORS。

### 鉴权

部署方通过 `npx wrangler secret put API_KEYS` 配置 key（多个用英文逗号分隔）后，第三方调用必须带请求头：

```bash
curl -X POST "https://tts.xuerk.com/v1/audio/speech" \
  -H "Authorization: Bearer $TTS_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"input": "你好", "voice": "zh-CN-XiaoxiaoNeural"}' \
  --output speech.mp3
```

下文其他示例同样加上这一行 `Authorization` 头即可。本站网页前端发出的同源请求不需要 key；未配置 `API_KEYS` 时不做校验。

**Node.js（18+）**

```js
import { createWriteStream } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const res = await fetch("https://tts.xuerk.com/v1/audio/speech", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${process.env.TTS_API_KEY}`,
    "Content-Type": "application/json"
  },
  body: JSON.stringify({ input: "你好", voice: "zh-CN-XiaoxiaoNeural" })
});
if (!res.ok) throw new Error(`${res.status}: ${(await res.json()).error.message}`);

// 长文本是流式返回的，边下载边写盘
await pipeline(Readable.fromWeb(res.body), createWriteStream("speech.mp3"));
```

**Python**

```python
import os
import requests

resp = requests.post(
    "https://tts.xuerk.com/v1/audio/speech",
    headers={"Authorization": f"Bearer {os.environ['TTS_API_KEY']}"},
    json={"input": "你好", "voice": "zh-CN-XiaoxiaoNeural"},
    stream=True,
    timeout=30,
)
if resp.status_code != 200:
    raise RuntimeError(f"{resp.status_code}: {resp.json()['error']['message']}")

with open("speech.mp3", "wb") as f:
    for chunk in resp.iter_content(8192):
        f.write(chunk)
```

| 状态码 | `error.code` | 原因 |
|------|------|------|
| 401 | `invalid_api_key` | 缺少 key、格式不是 `Bearer <key>`，或 key 不在 `API_KEYS` 中 |
| 429 | `rate_limit_exceeded` | 同一 IP 每分钟超过 20 次请求（所有 `/v1/*` 接口合计） |

API key 只应放在服务端，写进网页、App 或公开仓库即等于公开。

### 文字转语音

`POST /v1/audio/speech`，返回 `audio/mpeg`。

**JSON 请求**

```bash
curl -X POST "https://tts.xuerk.com/v1/audio/speech" \
  -H "Content-Type: application/json" \
  -d '{"input": "你好，这是一个测试", "voice": "zh-CN-XiaoxiaoNeural", "speed": 1.0, "pitch": "0", "style": "general"}' \
  --output speech.mp3
```

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `input` | string | — | 要转换的文本，可包含[文本指令](#文本指令) |
| `voice` | string | `zh-CN-XiaoxiaoNeural` | Edge TTS 语音名，如 `en-US-JennyNeural`、`ja-JP-NanamiNeural` |
| `speed` | number | `1.0` | 语速倍率 |
| `pitch` | string | `"0"` | 音调偏移（Hz） |
| `volume` | string | `"0"` | 音量偏移（`0.5` 表示 +50%） |
| `style` | string | `general` | 说话风格：`general` `assistant` `chat` `customerservice` `newscast` `affectionate` `calm` `cheerful` `gentle` `lyrical` `serious` |
| `ssml` | string | — | 完整 SSML 文档（≤8KB）。提供时忽略上面所有参数，原样发送给 Edge TTS |

SSML 至少需要包含 `<speak>` 根元素和 `<voice name="…">`：

```json
{ "ssml": "<speak version=\"1.0\" xmlns=\"http://www.w3.org/2001/10/synthesis\" xml:lang=\"zh-CN\"><voice name=\"zh-CN-YunxiNeural\">你好<break time=\"500ms\"/>世界</voice></speak>" }
```

**上传 txt 文件**

```bash
curl -X POST "https://tts.xuerk.com/v1/audio/speech" \
  -F "file=@article.txt" -F "voice=zh-CN-YunxiNeural" -F "speed=1.2" \
  --output speech.mp3
```

文件需为 `.txt` 或 `text/*`，最大 500KB、10000 字符。其余参数同 JSON 请求（不支持 `ssml`）。

**长文本**：超过 300 字时，按长度自动分为约 8 段（每段 300–1500 字，最多 40 段）并行合成。第一段完成后即以分块传输（`Transfer-Encoding: chunked`）按顺序返回音频；若之后某段失败，响应流会中断。

### 文本指令

在 `input` 中插入以下标记。格式为 `[名称:值]内容[/名称]`，`pause` 为自闭合。参数非法、未闭合或交叉嵌套的标记会按原文朗读，不会报错。

| 指令 | 示例 | 取值 |
|------|------|------|
| 停顿 | `[pause:500ms]` `[pause:1.5s]` `[pause:strong]` `[pause]` | 毫秒或秒（最长 5 秒），或 `x-weak` ~ `x-strong` |
| 重音 | `[emphasis:strong]重点[/emphasis]` | `reduced` `moderate` `strong` `x-strong`，可省略 |
| 语速 | `[rate:slow]…[/rate]` | `x-slow` ~ `x-fast`，或 `±N%` |
| 音调 | `[pitch:+10Hz]…[/pitch]` | `x-low` ~ `x-high`，或 `±NHz` / `±N%` / `±Nst` |
| 音量 | `[volume:loud]…[/volume]` | `silent` ~ `x-loud`，或 `±NdB` / `±N%` |
| 情感风格 | `[style:cheerful,1.5]…[/style]` | 风格名，可选强度 0.01–2.0（仅部分中文语音） |
| 读法 | `[say-as:telephone]13800138000[/say-as]` | `digits` `telephone` `date` `time` `characters` `cardinal` `ordinal` 等 |
| 替换读音 | `[sub:北京]bj[/sub]` | 实际朗读的文字 |

phoneme、lang、audio 等更多能力请使用 SSML 模式。

### 语音转文字

`POST /v1/audio/transcriptions`，`multipart/form-data`，返回 JSON。

```bash
curl -X POST "https://tts.xuerk.com/v1/audio/transcriptions" \
  -F "file=@audio.mp3" \
  -F "token=your-siliconflow-token"   # 可选，不传则使用内置 Token
```

```json
{ "text": "转录结果" }
```

请求转发到硅基流动 API，模型为 `FunAudioLLM/SenseVoiceSmall`。

### 错误格式

错误响应与 OpenAI 一致：

```json
{ "error": { "message": "文本内容为空", "type": "api_error", "param": null, "code": "edge_tts_error" } }
```

## 项目结构

```text
├── src/                  # Cloudflare Worker，只处理 /v1/* API
│   ├── index.js          # 入口与路由
│   ├── tts.js            # Edge TTS 合成、自适应分段、并发与流式返回、SSML 模式
│   ├── markers.js        # 文本指令 → SSML
│   ├── edge-auth.js      # Edge TTS 鉴权 token 获取与缓存
│   ├── upload.js         # txt 文件上传转语音
│   ├── transcription.js  # 语音转文字（硅基流动）
│   └── http.js           # CORS 与错误响应
├── public/               # 静态前端，由 Workers Assets 托管
│   ├── index.html
│   ├── css/styles.css
│   └── js/               # 原生 ES modules
├── test/                 # node:test 单元测试
├── package.json
└── wrangler.toml
```

请求命中 `public/` 中的文件时由 Workers Assets 直接返回（包括 `/`），其余请求进入 Worker。

## 限制与说明

- 文字转语音使用的是 Microsoft Edge 的非公开接口，可能随时变更或限流。高并发时若频繁出现 429，可调小 `src/tts.js` 中的 `CONCURRENCY`。
- Cloudflare Workers 单次请求的子请求数有限，因此单次文本最多分为 40 段。
- 语音转文字的内置 Token 写在 `src/transcription.js` 中，额度用尽或失效后需要自行提供 Token。
- 本项目仅供个人学习与非商业用途；语音技术与音频版权归属原技术方。

## 许可证

[MIT](LICENSE)
