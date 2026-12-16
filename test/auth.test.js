import { test } from "node:test";
import assert from "node:assert/strict";
import { checkAuth, parseKeys } from "../src/auth.js";

const BASE = "https://tts.example.com/v1/audio/speech";

function req(headers = {}) {
    return new Request(BASE, { method: "POST", headers });
}

test("parseKeys splits, trims and drops empty entries", () => {
    assert.deepEqual(parseKeys("a, b ,,c"), ["a", "b", "c"]);
    assert.deepEqual(parseKeys(""), []);
    assert.deepEqual(parseKeys(undefined), []);
});

test("no API_KEYS configured disables the check entirely", () => {
    assert.equal(checkAuth(req(), {}), null);
    assert.equal(checkAuth(req({ authorization: "Bearer whatever" }), { API_KEYS: " , " }), null);
});

test("valid bearer key is accepted", () => {
    const env = { API_KEYS: "key-one" };
    assert.equal(checkAuth(req({ authorization: "Bearer key-one" }), env), null);
    assert.equal(checkAuth(req({ authorization: "bearer key-one" }), env), null);
    assert.equal(checkAuth(req({ authorization: "  Bearer   key-one  " }), env), null);
});

test("any key in the comma-separated list is accepted", () => {
    const env = { API_KEYS: "key-one, key-two" };
    assert.equal(checkAuth(req({ authorization: "Bearer key-two" }), env), null);
});

test("wrong or malformed Authorization returns 401 with OpenAI error shape", async () => {
    const env = { API_KEYS: "key-one" };
    for (const header of ["Bearer wrong", "Bearer", "Bearer key-one extra", "Basic key-one", ""]) {
        const res = checkAuth(req({ authorization: header }), env);
        assert.ok(res instanceof Response, `header ${JSON.stringify(header)} should be rejected`);
        assert.equal(res.status, 401);
        assert.equal(res.headers.get("Access-Control-Allow-Origin"), "*");
        const body = await res.json();
        assert.equal(body.error.type, "invalid_request_error");
        assert.equal(body.error.code, "invalid_api_key");
        assert.match(body.error.message, /Bearer/);
    }
});

test("key comparison does not accept a prefix of a real key", () => {
    assert.equal(checkAuth(req({ authorization: "Bearer key-on" }), { API_KEYS: "key-one" }).status, 401);
});

test("same-origin page requests pass without a key", () => {
    const env = { API_KEYS: "key-one" };
    assert.equal(checkAuth(req({ "sec-fetch-site": "same-origin" }), env), null);
    assert.equal(checkAuth(req({ origin: "https://tts.example.com" }), env), null);
    assert.equal(checkAuth(req({ referer: "https://tts.example.com/" }), env), null);
});

test("cross-origin browser requests without a key are rejected", () => {
    const env = { API_KEYS: "key-one" };
    for (const headers of [
        { "sec-fetch-site": "cross-site" },
        { origin: "https://evil.example.com" },
        { referer: "https://evil.example.com/page" },
        { referer: "not a url" },
        {}
    ]) {
        assert.equal(checkAuth(req(headers), env).status, 401, JSON.stringify(headers));
    }
});

test("Sec-Fetch-Site takes precedence over Origin", () => {
    const env = { API_KEYS: "key-one" };
    assert.equal(checkAuth(req({ "sec-fetch-site": "cross-site", origin: "https://tts.example.com" }), env).status, 401);
    assert.equal(checkAuth(req({ "sec-fetch-site": "same-origin", origin: "https://evil.example.com" }), env), null);
});

test("a valid key still works from a cross-origin caller", () => {
    const env = { API_KEYS: "key-one" };
    assert.equal(checkAuth(req({ "sec-fetch-site": "cross-site", authorization: "Bearer key-one" }), env), null);
    assert.equal(checkAuth(req({ origin: "https://partner.example.com", authorization: "Bearer key-one" }), env), null);
});

test("Origin is compared against the request URL, not a fixed host", () => {
    const env = { API_KEYS: "key-one" };
    const local = new Request("http://localhost:8787/v1/audio/speech", {
        method: "POST",
        headers: { origin: "http://localhost:8787" }
    });
    assert.equal(checkAuth(local, env), null);
});
