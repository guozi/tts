export function makeCORSHeaders() {
    return {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET,HEAD,POST,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization, x-api-key",
        "Access-Control-Max-Age": "86400"
    };
}

// OpenAI 风格的错误响应
export function jsonError(status, message, type, param, code) {
    return new Response(JSON.stringify({
        error: { message, type, param, code }
    }), {
        status,
        headers: {
            "Content-Type": "application/json",
            ...makeCORSHeaders()
        }
    });
}

export function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}
