// Worker 入口：只处理 /v1/* API，前端页面由 Workers Assets（public/）托管
import { makeCORSHeaders, jsonError } from "./http.js";
import { synthesize, synthesizeSsml, validateSsml } from "./tts.js";
import { handleFileUpload } from "./upload.js";
import { handleAudioTranscription } from "./transcription.js";
import { checkAuth } from "./auth.js";

export default {
    async fetch(request, env, ctx) {
        return handleRequest(request, env);
    }
};

async function handleRequest(request, env) {
    if (request.method === "OPTIONS") {
        return handleOptions(request);
    }

    // 按客户端 IP 限流（binding 见 wrangler.toml；未配置时跳过）
    if (env.LIMITER) {
        const ip = request.headers.get("cf-connecting-ip") || "unknown";
        const { success } = await env.LIMITER.limit({ key: ip });
        if (!success) {
            return jsonError(429, "请求频率过高，请稍后再试", "rate_limit_error", null, "rate_limit_exceeded");
        }
    }

    // 先限流再鉴权，错误 key 的尝试也计入次数
    const denied = checkAuth(request, env);
    if (denied) return denied;

    const path = new URL(request.url).pathname;

    if (path === "/v1/audio/transcriptions") {
        try {
            return await handleAudioTranscription(request);
        } catch (error) {
            console.error("Audio transcription error:", error);
            return jsonError(500, error.message, "api_error", null, "transcription_error");
        }
    }

    if (path === "/v1/audio/speech") {
        try {
            const contentType = request.headers.get("content-type") || "";

            // 处理文件上传
            if (contentType.includes("multipart/form-data")) {
                return await handleFileUpload(request);
            }

            // 处理JSON请求（兼容 OpenAI TTS 格式）
            const requestBody = await request.json();

            // SSML 模式：{ "ssml": "<speak>…</speak>" }，忽略其他参数
            if (requestBody.ssml !== undefined) {
                const invalid = validateSsml(requestBody.ssml);
                if (invalid) {
                    return jsonError(400, invalid, "invalid_request_error", "ssml", "invalid_ssml");
                }
                return await synthesizeSsml(requestBody.ssml);
            }

            const {
                input,
                voice = "zh-CN-XiaoxiaoNeural",
                speed = '1.0',
                volume = '0',
                pitch = '0',
                style = "general"
            } = requestBody;

            return await synthesize(input, { voice, speed, pitch, volume, style });

        } catch (error) {
            console.error("Error:", error);
            return jsonError(500, error.message, "api_error", null, "edge_tts_error");
        }
    }

    // 默认返回 404
    return new Response("Not Found", { status: 404 });
}

async function handleOptions(request) {
    return new Response(null, {
        status: 204,
        headers: {
            ...makeCORSHeaders(),
            "Access-Control-Allow-Methods": "GET,HEAD,POST,OPTIONS",
            "Access-Control-Allow-Headers": request.headers.get("Access-Control-Request-Headers") || "Authorization"
        }
    });
}
