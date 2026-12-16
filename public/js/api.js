// Thin wrappers around the Worker API. Both throw Error(message) on non-2xx.
// speech() returns the Response so the caller can consume the audio as a stream.
async function readError(response, fallback) {
    try {
        const data = await response.json();
        return data.error?.message || fallback;
    } catch {
        return fallback + ' (' + response.status + ')';
    }
}

export async function speech(body) {
    const isForm = body instanceof FormData;
    const response = await fetch('/v1/audio/speech', {
        method: 'POST',
        headers: isForm ? undefined : { 'Content-Type': 'application/json' },
        body: isForm ? body : JSON.stringify(body)
    });
    if (!response.ok) throw new Error(await readError(response, 'HTTP error'));
    return response;
}

export async function transcribe(formData) {
    const response = await fetch('/v1/audio/transcriptions', { method: 'POST', body: formData });
    if (!response.ok) throw new Error(await readError(response, 'HTTP error'));
    return response.json();
}
