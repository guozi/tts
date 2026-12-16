import { synthesize } from "./tts.js";
import { jsonError } from "./http.js";

// 处理 txt 文件上传转语音
export async function handleFileUpload(request) {
    try {
        const formData = await request.formData();
        const file = formData.get('file');
        const voice = formData.get('voice') || 'zh-CN-XiaoxiaoNeural';
        const speed = formData.get('speed') || '1.0';
        const volume = formData.get('volume') || '0';
        const pitch = formData.get('pitch') || '0';
        const style = formData.get('style') || 'general';

        // 验证文件
        if (!file) {
            return jsonError(400, "未找到上传的文件", "invalid_request_error", "file", "missing_file");
        }

        // 验证文件类型
        if (!file.type.includes('text/') && !file.name.toLowerCase().endsWith('.txt')) {
            return jsonError(400, "不支持的文件类型，请上传txt文件", "invalid_request_error", "file", "invalid_file_type");
        }

        // 验证文件大小（限制为500KB）
        if (file.size > 500 * 1024) {
            return jsonError(400, "文件大小超过限制（最大500KB）", "invalid_request_error", "file", "file_too_large");
        }

        // 读取文件内容
        const text = await file.text();

        // 验证文本内容
        if (!text.trim()) {
            return jsonError(400, "文件内容为空", "invalid_request_error", "file", "empty_file");
        }

        // 文本长度限制（10000字符）
        if (text.length > 10000) {
            return jsonError(400, "文本内容过长（最大10000字符）", "invalid_request_error", "file", "text_too_long");
        }

        // 调用TTS服务
        return await synthesize(text, { voice, speed, pitch, volume, style });

    } catch (error) {
        console.error("文件上传处理失败:", error);
        return jsonError(500, "文件处理失败", "api_error", null, "file_processing_error");
    }
}
