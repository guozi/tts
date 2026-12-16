// Worker 入口：只处理 /v1/* API，前端页面由 Workers Assets（public/）托管
import { makeCORSHeaders, jsonError } from "./http.js";
import { synthesize, synthesizeSsml, validateSsml } from "./tts.js";
import { handleFileUpload } from "./upload.js";
import { handleAudioTranscription } from "./transcription.js";

export default {
    async fetch(request, env, ctx) {
        return handleRequest(request);
    }
};

async function handleRequest(request) {
    if (request.method === "OPTIONS") {
        return handleOptions(request);
    }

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
