// API 鉴权：第三方调用需带 Authorization: Bearer <api-key>。
// 未配置 API_KEYS（wrangler secret）时完全跳过；配置后同源请求（自带网页前端）免 key。
import { jsonError } from "./http.js";

const BEARER = /^Bearer\s+(\S+)$/i;

// 返回 null 表示放行，否则返回 401 响应
export function checkAuth(request, env) {
    const keys = parseKeys(env.API_KEYS);
    if (!keys.length) return null;

    const header = request.headers.get("authorization");
    if (header !== null) {
        const match = BEARER.exec(header.trim());
        if (!match || !keys.some((key) => safeEqual(key, match[1]))) {
            return unauthorized("Authorization 无效，格式为 Bearer <api-key>");
        }
        return null;
    }

    if (isSameOrigin(request)) return null;
    return unauthorized("缺少 Authorization 头，格式为 Bearer <api-key>");
}

export function parseKeys(raw) {
    return (raw || "").split(",").map((key) => key.trim()).filter(Boolean);
}

// 依据浏览器自动附带的 Sec-Fetch-Site / Origin / Referer 判定（网页 JS 无法篡改）。
// 注意：curl 等非浏览器客户端可以伪造这些头，因此这只能区分"诚实的第三方"，不是强鉴权
function isSameOrigin(request) {
    const url = new URL(request.url);
    const fetchSite = request.headers.get("sec-fetch-site");
    if (fetchSite) return fetchSite === "same-origin";

    const origin = request.headers.get("origin");
    if (origin) return origin === url.origin;

    const referer = request.headers.get("referer");
    if (referer) {
        try {
            return new URL(referer).origin === url.origin;
        } catch {
            return false;
        }
    }
    return false;
}

// 定长比较，避免按字符逐位短路泄露 key 前缀
function safeEqual(a, b) {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
}

function unauthorized(message) {
    return jsonError(401, message, "invalid_request_error", null, "invalid_api_key");
}
