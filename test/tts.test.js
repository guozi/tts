import { test } from "node:test";
import assert from "node:assert/strict";
import { escapeXmlText, getSsml, optimizedTextSplit, toProsody, chunkSizeFor, synthesizeAll } from "../src/tts.js";

test("escapeXmlText escapes XML special characters, & first", () => {
    assert.equal(escapeXmlText(`a & b < c > "d" 'e'`), "a &amp; b &lt; c &gt; &quot;d&quot; &apos;e&apos;");
    assert.equal(escapeXmlText("&lt;"), "&amp;lt;");
});

test("getSsml embeds escaped text and prosody params", () => {
    const ssml = getSsml(`"hi" & <x>`, "zh-CN-XiaoxiaoNeural", "+20%", "+5Hz", "+0%", "cheerful");
    assert.match(ssml, /<voice name="zh-CN-XiaoxiaoNeural">/);
    assert.match(ssml, /style="cheerful"/);
    assert.match(ssml, /<prosody rate="\+20%" pitch="\+5Hz" volume="\+0%">&quot;hi&quot; &amp; &lt;x&gt;<\/prosody>/);
    assert.doesNotMatch(ssml, /<break/);
    assert.match(getSsml("a", "v", "+0%", "+0Hz", "+0%", "general", 500), /<break time="500ms" \/>/);
});

test("toProsody converts OpenAI-style params to SSML strings", () => {
    assert.deepEqual(toProsody("1.0", "0", "0"), { rate: "+0%", pitch: "+0Hz", volume: "+0%" });
    assert.deepEqual(toProsody(1.5, "10", "0.5"), { rate: "+50%", pitch: "+10Hz", volume: "+50%" });
    assert.deepEqual(toProsody(0.5, "-20", "-0.3"), { rate: "-50%", pitch: "-20Hz", volume: "-30%" });
});

test("optimizedTextSplit keeps short text as a single chunk with its punctuation", () => {
    assert.deepEqual(optimizedTextSplit("你好。世界！", 1500), ["你好。世界！"]);
    assert.deepEqual(optimizedTextSplit("第一行\n第二行", 1500), ["第一行。第二行"]);
});

test("optimizedTextSplit never exceeds maxChunkSize and loses no content", () => {
    const sentence = "这是一个测试句子";            // 8 chars
    const text = Array(50).fill(sentence).join("。");
    const chunks = optimizedTextSplit(text, 30);
    assert.ok(chunks.length > 1);
    for (const c of chunks) assert.ok(c.length <= 30, `chunk too long: ${c.length}`);
    assert.equal(chunks.join("").replace(/。/g, ""), sentence.repeat(50));
});

test("optimizedTextSplit hard-splits a single overlong sentence", () => {
    const chunks = optimizedTextSplit("a".repeat(25), 10);
    assert.deepEqual(chunks, ["a".repeat(10), "a".repeat(10), "a".repeat(5)]);
});

test("optimizedTextSplit drops empty sentences", () => {
    assert.deepEqual(optimizedTextSplit("\n\n。。！？\n", 1500), []);
});

test("chunkSizeFor targets ~8 parallel chunks within [300, 1500]", () => {
    assert.equal(chunkSizeFor(500), 300);
    assert.equal(chunkSizeFor(3520), 440);
    assert.equal(chunkSizeFor(8000), 1000);
    assert.equal(chunkSizeFor(20000), 1500);
});

const sleep = ms => new Promise(r => setTimeout(r, ms));

test("synthesizeAll respects the concurrency limit and keeps result order", async () => {
    let active = 0, peak = 0;
    const chunks = Array.from({ length: 10 }, (_, i) => i);
    const { pending } = synthesizeAll(chunks, async (c) => {
        active++; peak = Math.max(peak, active);
        await sleep(250 - c * 10);        // later chunks finish faster; must outlast the 100ms start stagger
        active--;
        return c * 10;
    }, 3);
    assert.deepEqual(await Promise.all(pending), chunks.map(c => c * 10));
    assert.equal(peak, 3);
});

test("synthesizeAll stops starting new chunks after a failure", async () => {
    let started = 0;
    const { pending } = synthesizeAll([0, 1, 2, 3, 4, 5], async (c) => {
        started++;
        if (c === 0) throw new Error("boom");
        await sleep(50);
        return c;
    }, 2);
    await assert.rejects(pending[0], /boom/);
    await assert.rejects(pending[5], /中止/);
    await sleep(200);
    assert.ok(started < 6, `started ${started} chunks`);
});
