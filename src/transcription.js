import { makeCORSHeaders, jsonError } from "./http.js";

const DEFAULT_TOKEN = 'sk-wtldsvuprmwltxpbspbmawtolbacghzawnjhtlzlnujjkfhh';

// 处理语音转录（转发到硅基流动 API）
export async function handleAudioTranscription(request) {
    try {
        // 验证请求方法
        if (request.method !== 'POST') {
            return jsonError(405, "只支持POST方法", "invalid_request_error", "method", "method_not_allowed");
        }

        const contentType = request.headers.get("content-type") || "";

        // 验证Content-Type
        if (!contentType.includes("multipart/form-data")) {
            return jsonError(400, "请求必须使用multipart/form-data格式", "invalid_request_error", "content-type", "invalid_content_type");
        }

        // 解析FormData
        const formData = await request.formData();
        const audioFile = formData.get('file');
        const customToken = formData.get('token');

        // 验证音频文件
        if (!audioFile) {
            return jsonError(400, "未找到音频文件", "invalid_request_error", "file", "missing_file");
        }

        // 验证文件大小（限制为10MB）
        if (audioFile.size > 10 * 1024 * 1024) {
            return jsonError(400, "音频文件大小不能超过10MB", "invalid_request_error", "file", "file_too_large");
        }

        // 验证音频文件格式
        const allowedTypes = [
            'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/m4a', 'audio/flac', 'audio/aac',
            'audio/ogg', 'audio/webm', 'audio/amr', 'audio/3gpp'
        ];

        const isValidType = allowedTypes.some(type =>
            audioFile.type.includes(type) ||
            audioFile.name.toLowerCase().match(/\.(mp3|wav|m4a|flac|aac|ogg|webm|amr|3gp)$/i)
        );

        if (!isValidType) {
            return jsonError(400, "不支持的音频文件格式，请上传mp3、wav、m4a、flac、aac、ogg、webm、amr或3gp格式的文件", "invalid_request_error", "file", "invalid_file_type");
        }

        // 使用默认token或用户提供的token
        const token = customToken || DEFAULT_TOKEN;

        // 构建发送到硅基流动API的FormData
        const apiFormData = new FormData();
        apiFormData.append('file', audioFile);
        apiFormData.append('model', 'FunAudioLLM/SenseVoiceSmall');

        // 发送请求到硅基流动API
        const apiResponse = await fetch('https://api.siliconflow.cn/v1/audio/transcriptions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`
            },
            body: apiFormData
        });

        if (!apiResponse.ok) {
            const errorText = await apiResponse.text();
            console.error('硅基流动API错误:', apiResponse.status, errorText);

            let errorMessage = '语音转录服务暂时不可用';

            if (apiResponse.status === 401) {
                errorMessage = 'API Token无效，请检查您的配置';
            } else if (apiResponse.status === 429) {
                errorMessage = '请求过于频繁，请稍后再试';
            } else if (apiResponse.status === 413) {
                errorMessage = '音频文件太大，请选择较小的文件';
            }

            return jsonError(apiResponse.status, errorMessage, "api_error", null, "transcription_api_error");
        }

        // 获取转录结果
        const transcriptionResult = await apiResponse.json();

        // 返回转录结果
        return new Response(JSON.stringify(transcriptionResult), {
            headers: {
                "Content-Type": "application/json",
                ...makeCORSHeaders()
            }
        });

    } catch (error) {
        console.error("语音转录处理失败:", error);
        return jsonError(500, "语音转录处理失败", "api_error", null, "transcription_processing_error");
    }
}
