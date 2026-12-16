import { getEndpoint } from "./edge-auth.js";
import { makeCORSHeaders, delay } from "./http.js";
import { escapeXmlText, renderMarkers, splitSentences } from "./markers.js";

export { escapeXmlText };

const OUTPUT_FORMAT = "audio-24khz-48kbitrate-mono-mp3";

// 将 OpenAI 风格参数（speed 倍率 / pitch / volume）转换为 SSML prosody 字符串
export function toProsody(speed, pitch, volume) {
    let rate = parseInt(String((parseFloat(speed) - 1.0) * 100));
    let numVolume = parseInt(String(parseFloat(volume) * 100));
    let numPitch = parseInt(pitch);
    return {
        rate: rate >= 0 ? `+${rate}%` : `${rate}%`,
        pitch: numPitch >= 0 ? `+${numPitch}Hz` : `${numPitch}Hz`,
        volume: numVolume >= 0 ? `+${numVolume}%` : `${numVolume}%`
    };
}

// 便捷入口：接收 OpenAI 风格参数并返回 Response
export function synthesize(text, { voice, speed, pitch, volume, style }) {
    const p = toProsody(speed, pitch, volume);
    return getVoice(text, voice, p.rate, p.pitch, p.volume, style, OUTPUT_FORMAT);
}

export const SSML_MAX_BYTES = 8 * 1024;

// SSML 模式的基本校验；返回错误信息或 null
export function validateSsml(ssml) {
    if (typeof ssml !== 'string' || !ssml.trim()) return "SSML 内容为空";
    if (new TextEncoder().encode(ssml).length > SSML_MAX_BYTES) return "SSML 内容过长（最大8KB）";
    const s = ssml.trim();
    if (!/^(<\?xml[^>]*\?>\s*)?<speak[\s>]/.test(s) || !/<\/speak>$/.test(s)) return "SSML 必须以 <speak> 开始并以 </speak> 结束";
    if (!/<voice\s+name=/.test(s)) return "SSML 中必须包含 <voice name=\"...\"> 元素";
    return null;
}

// SSML 模式：原样发送给 Edge TTS（不分块）
export async function synthesizeSsml(ssml) {
    const audioBlob = await requestAudio(ssml.trim(), OUTPUT_FORMAT);
    return new Response(audioBlob, {
        headers: {
            "Content-Type": "audio/mpeg",
            ...makeCORSHeaders()
        }
    });
}

// 优化文本分块函数
export function optimizedTextSplit(text, maxChunkSize = 1500) {
    const chunks = [];
    const sentences = splitSentences(text);
    let currentChunk = '';

    for (const sentence of sentences) {
        const trimmedSentence = sentence.trim();
        // 跳过空句和只剩句末标点的句子
        if (!trimmedSentence.replace(/[。！？]/g, '')) continue;

        // 如果单个句子就超过最大长度，按字符分割
        if (trimmedSentence.length > maxChunkSize) {
            if (currentChunk) {
                chunks.push(currentChunk.trim());
                currentChunk = '';
            }

            // 分割长句子：优先在空白/标点处断开（照顾英文等无中文句号的语言），找不到再按字符硬切
            let rest = trimmedSentence;
            while (rest.length > maxChunkSize) {
                const window = rest.slice(0, maxChunkSize);
                const cut = Math.max(window.search(/[\s,.;:!?，、；：][^\s,.;:!?，、；：]*$/) + 1, 0);
                const at = cut > maxChunkSize / 2 ? cut : maxChunkSize;
                chunks.push(rest.slice(0, at).trim());
                rest = rest.slice(at).trim();
            }
            if (rest) chunks.push(rest);
        } else if ((currentChunk + trimmedSentence).length > maxChunkSize) {
            // 当前块加上新句子会超过限制，先保存当前块
            if (currentChunk) {
                chunks.push(currentChunk.trim());
            }
            currentChunk = trimmedSentence;
        } else {
            // 添加到当前块
            currentChunk += (currentChunk && !/[。！？]$/.test(currentChunk) ? '。' : '') + trimmedSentence;
        }
    }

    // 添加最后一个块
    if (currentChunk.trim()) {
        chunks.push(currentChunk.trim());
    }

    return chunks.filter(chunk => chunk.length > 0);
}

// 分段并发参数：目标约 CONCURRENCY 段并行合成（合成耗时与单段长度近似成正比）
const MIN_CHUNK = 300;
const MAX_CHUNK = 1500;
const CONCURRENCY = 8;
const MAX_CHUNKS = 40; // CloudFlare 单次请求子请求上限为 50

// 根据文本长度决定每段的目标字数
export function chunkSizeFor(length) {
    return Math.min(MAX_CHUNK, Math.max(MIN_CHUNK, Math.ceil(length / CONCURRENCY)));
}

// 以最多 limit 个并发合成所有分段，返回与 chunks 顺序一致的 Promise 数组。
// 任一分段失败后不再发起新的请求；stop() 可在客户端中断时提前终止。
export function synthesizeAll(chunks, synth, limit = CONCURRENCY) {
    let next = 0;
    let stopped = false;
    const slots = chunks.map(() => {
        const slot = {};
        slot.promise = new Promise((resolve, reject) => { slot.resolve = resolve; slot.reject = reject; });
        slot.promise.catch(() => {}); // 避免未消费的失败分段触发 unhandled rejection
        return slot;
    });

    async function worker(index) {
        await delay(index * 100); // 首轮请求错开发送
        while (!stopped && next < chunks.length) {
            const i = next++;
            try {
                slots[i].resolve(await synth(chunks[i], i));
            } catch (error) {
                console.error(`处理音频块失败 (块 ${i + 1}/${chunks.length}):`, error);
                stopped = true;
                slots[i].reject(error);
            }
        }
        // 已停止时，未开始的分段统一标记失败
        for (let i = next; i < chunks.length; i++) slots[i].reject(new Error("合成已中止"));
    }

    for (let w = 0; w < Math.min(limit, chunks.length); w++) worker(w);
    return { pending: slots.map(s => s.promise), stop: () => { stopped = true; } };
}

export async function getVoice(text, voiceName = "zh-CN-XiaoxiaoNeural", rate = '+0%', pitch = '+0Hz', volume = '+0%', style = "general", outputFormat = OUTPUT_FORMAT) {
    try {
        // 文本预处理
        const cleanText = text.trim();
        if (!cleanText) {
            throw new Error("文本内容为空");
        }

        // 如果文本很短，直接处理
        if (cleanText.length <= MIN_CHUNK) {
            const audioBlob = await getAudioChunk(cleanText, voiceName, rate, pitch, volume, style, outputFormat);
            return new Response(audioBlob, {
                headers: {
                    "Content-Type": "audio/mpeg",
                    ...makeCORSHeaders()
                }
            });
        }

        // 优化的文本分块
        const chunks = optimizedTextSplit(cleanText, chunkSizeFor(cleanText.length));

        // 检查分块数量，防止超过CloudFlare限制
        if (chunks.length > MAX_CHUNKS) {
            throw new Error(`文本过长，分块数量(${chunks.length})超过限制。请缩短文本或分批处理。`);
        }

        console.log(`文本已分为 ${chunks.length} 个块进行处理`);

        const { pending, stop } = synthesizeAll(
            chunks,
            chunk => getAudioChunk(chunk, voiceName, rate, pitch, volume, style, outputFormat)
        );

        // 等第一段完成再返回响应头：第一段失败时仍能返回 JSON 错误
        await pending[0];

        // 之后按顺序流式返回各段音频（MP3 帧可直接拼接），无需等待全部完成。
        // 后续分段失败时中断响应流，客户端读取 body 会报错。
        let index = 0;
        const body = new ReadableStream({
            async pull(controller) {
                if (index >= pending.length) {
                    controller.close();
                    return;
                }
                try {
                    const blob = await pending[index++];
                    controller.enqueue(new Uint8Array(await blob.arrayBuffer()));
                } catch (error) {
                    console.error("语音合成失败（流式返回中）:", error);
                    stop();
                    controller.error(error);
                }
            },
            cancel() {
                stop();
            }
        });

        return new Response(body, {
            headers: {
                "Content-Type": "audio/mpeg",
                ...makeCORSHeaders()
            }
        });

    } catch (error) {
        console.error("语音合成失败:", error);
        return new Response(JSON.stringify({
            error: {
                message: error.message || String(error),
                type: "api_error",
                param: `${voiceName}, ${rate}, ${pitch}, ${volume}, ${style}, ${outputFormat}`,
                code: "edge_tts_error"
            }
        }), {
            status: 500,
            headers: {
                "Content-Type": "application/json",
                ...makeCORSHeaders()
            }
        });
    }
}

//获取单个音频数据
async function getAudioChunk(text, voiceName, rate, pitch, volume, style, outputFormat = OUTPUT_FORMAT, maxRetries = 3) {
    // 处理文本中的延迟标记
    let m = text.match(/\[(\d+)\]\s*?$/);
    let slien = 0;
    if (m && m.length == 2) {
        slien = parseInt(m[1]);
        text = text.replace(m[0], '');
    }

    // 验证文本长度
    if (!text.trim()) {
        throw new Error("文本块为空");
    }

    if (text.length > 2000) {
        throw new Error(`文本块过长: ${text.length} 字符，最大支持2000字符`);
    }

    return requestAudio(getSsml(text, voiceName, rate, pitch, volume, style, slien), outputFormat, maxRetries);
}

// 发送 SSML 到 Edge TTS（增强错误处理和重试机制）
async function requestAudio(ssml, outputFormat = OUTPUT_FORMAT, maxRetries = 3) {
    const retryDelay = 500; // 重试延迟500ms

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            const endpoint = await getEndpoint();
            const url = `https://${endpoint.r}.tts.speech.microsoft.com/cognitiveservices/v1`;

            const response = await fetch(url, {
                method: "POST",
                headers: {
                    "Authorization": endpoint.t,
                    "Content-Type": "application/ssml+xml",
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36 Edg/127.0.0.0",
                    "X-Microsoft-OutputFormat": outputFormat
                },
                body: ssml
            });

            if (!response.ok) {
                const errorText = await response.text();

                // 根据错误类型决定是否重试
                if (response.status === 429) {
                    // 频率限制，需要重试
                    if (attempt < maxRetries) {
                        console.log(`频率限制，第${attempt + 1}次重试，等待${retryDelay * (attempt + 1)}ms`);
                        await delay(retryDelay * (attempt + 1));
                        continue;
                    }
                    throw new Error(`请求频率过高，已重试${maxRetries}次仍失败`);
                } else if (response.status >= 500) {
                    // 服务器错误，可以重试
                    if (attempt < maxRetries) {
                        console.log(`服务器错误，第${attempt + 1}次重试，等待${retryDelay * (attempt + 1)}ms`);
                        await delay(retryDelay * (attempt + 1));
                        continue;
                    }
                    throw new Error(`Edge TTS服务器错误: ${response.status} ${errorText}`);
                } else {
                    // 客户端错误，不重试
                    throw new Error(`Edge TTS API错误: ${response.status} ${errorText}`);
                }
            }

            return await response.blob();

        } catch (error) {
            if (attempt === maxRetries) {
                // 最后一次重试失败
                throw new Error(`音频生成失败（已重试${maxRetries}次）: ${error.message}`);
            }

            // 如果是网络错误或其他可重试错误
            if (error.message.includes('fetch') || error.message.includes('network')) {
                console.log(`网络错误，第${attempt + 1}次重试，等待${retryDelay * (attempt + 1)}ms`);
                await delay(retryDelay * (attempt + 1));
                continue;
            }

            // 其他错误直接抛出
            throw error;
        }
    }
}

export function getSsml(text, voiceName, rate, pitch, volume, style, slien = 0) {
    // 渲染内联指令并对其余文本进行XML转义
    const escapedText = renderMarkers(text);
    // xml:lang 取自语音名（如 en-US-JennyNeural → en-US）
    const lang = (voiceName.match(/^[a-z]{2,3}-[A-Z]{2}/) || ["zh-CN"])[0];

    let slien_str = '';
    if (slien > 0) {
        slien_str = `<break time="${slien}ms" />`
    }
    return `<speak xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="http://www.w3.org/2001/mstts" version="1.0" xml:lang="${lang}">
                <voice name="${voiceName}">
                    <mstts:express-as style="${style}"  styledegree="2.0" role="default" >
                        <prosody rate="${rate}" pitch="${pitch}" volume="${volume}">${escapedText}</prosody>
                    </mstts:express-as>
                    ${slien_str}
                </voice>
            </speak>`;

}
