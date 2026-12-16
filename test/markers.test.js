import { test } from "node:test";
import assert from "node:assert/strict";
import { renderMarkers, splitSentences } from "../src/markers.js";
import { getSsml, optimizedTextSplit, validateSsml } from "../src/tts.js";

test("pause markers: default, ms, seconds, strength, clamped", () => {
    assert.equal(renderMarkers("a[pause]b"), 'a<break strength="medium"/>b');
    assert.equal(renderMarkers("a[pause:500ms]b"), 'a<break time="500ms"/>b');
    assert.equal(renderMarkers("a[pause:1.5s]b"), 'a<break time="1500ms"/>b');
    assert.equal(renderMarkers("a[pause:strong]b"), 'a<break strength="strong"/>b');
    assert.equal(renderMarkers("[pause:60s]"), '<break time="5000ms"/>');
});

test("paired markers render to SSML elements", () => {
    assert.equal(renderMarkers("[emphasis:strong]重点[/emphasis]"), '<emphasis level="strong">重点</emphasis>');
    assert.equal(renderMarkers("[emphasis]x[/emphasis]"), "<emphasis>x</emphasis>");
    assert.equal(renderMarkers("[rate:slow]慢[/rate]"), '<prosody rate="slow">慢</prosody>');
    assert.equal(renderMarkers("[rate:+50%]x[/rate]"), '<prosody rate="+50%">x</prosody>');
    assert.equal(renderMarkers("[pitch:+10Hz]x[/pitch]"), '<prosody pitch="+10Hz">x</prosody>');
    assert.equal(renderMarkers("[volume:loud]x[/volume]"), '<prosody volume="loud">x</prosody>');
    assert.equal(renderMarkers("[style:cheerful,1.5]x[/style]"), '<mstts:express-as style="cheerful" styledegree="1.5">x</mstts:express-as>');
    assert.equal(renderMarkers("[say-as:digits]123[/say-as]"), '<say-as interpret-as="digits">123</say-as>');
    assert.equal(renderMarkers("[sub:北京]bj[/sub]"), '<sub alias="北京">bj</sub>');
});

test("nested markers work; plain text is still escaped", () => {
    assert.equal(
        renderMarkers('[rate:slow]A & [emphasis]"B"[/emphasis][/rate]'),
        '<prosody rate="slow">A &amp; <emphasis>&quot;B&quot;</emphasis></prosody>'
    );
});

test("invalid, unknown or unclosed markers stay as plain text", () => {
    assert.equal(renderMarkers("[rate:fastest]x[/rate]"), "[rate:fastest]x[/rate]");
    assert.equal(renderMarkers("[foo]x[/foo]"), "[foo]x[/foo]");
    assert.equal(renderMarkers("[emphasis]x"), "[emphasis]x");
    assert.equal(renderMarkers("x[/rate]"), "x[/rate]");
    assert.equal(renderMarkers("[pause:abc]"), "[pause:abc]");
    // crossed nesting: [/rate] doesn't match top of stack → ignored; emphasis pair still valid, rate stays text
    assert.equal(renderMarkers("[rate:slow][emphasis]x[/rate][/emphasis]"), "[rate:slow]<emphasis>x[/rate]</emphasis>");
});

test("attribute values cannot inject XML", () => {
    assert.equal(renderMarkers('[sub:a"/><x y="]t[/sub]'), '<sub alias="a&quot;/&gt;&lt;x y=&quot;">t</sub>');
});

test("legacy trailing [1000] delay syntax is not treated as a marker", () => {
    assert.equal(renderMarkers("hello[1000]"), "hello[1000]");
});

test("splitSentences keeps sentence-ending punctuation and splits on newlines", () => {
    assert.deepEqual(splitSentences("一。二！三？四\n五"), ["一。", "二！", "三？", "四", "五"]);
});

test("splitSentences does not split inside a paired marker", () => {
    assert.deepEqual(splitSentences("前。[rate:slow]甲。乙[/rate]。后"), ["前。", "[rate:slow]甲。乙[/rate]。", "后"]);
});

test("optimizedTextSplit prefers word boundaries for long non-Chinese sentences", () => {
    const text = "word ".repeat(30).trim();       // 149 chars, no Chinese punctuation
    const chunks = optimizedTextSplit(text, 40);
    for (const c of chunks) {
        assert.ok(c.length <= 40);
        assert.match(c, /^(word ?)+$/, `split mid-word: "${c}"`);
    }
    assert.equal(chunks.join(" "), text);
});

test("getSsml derives xml:lang from the voice and renders markers", () => {
    const ssml = getSsml("Hi[pause:300ms]there", "en-US-JennyNeural", "+0%", "+0Hz", "+0%", "general");
    assert.match(ssml, /xml:lang="en-US"/);
    assert.match(ssml, /Hi<break time="300ms"\/>there/);
    assert.match(getSsml("x", "zh-CN-XiaoxiaoNeural", "+0%", "+0Hz", "+0%", "general"), /xml:lang="zh-CN"/);
});

test("validateSsml accepts a minimal document and rejects bad input", () => {
    const ok = '<speak version="1.0" xml:lang="zh-CN"><voice name="zh-CN-XiaoxiaoNeural">你好</voice></speak>';
    assert.equal(validateSsml(ok), null);
    assert.equal(validateSsml('<?xml version="1.0"?>\n' + ok), null);
    assert.match(validateSsml(""), /为空/);
    assert.match(validateSsml("hello"), /<speak>/);
    assert.match(validateSsml("<speak>你好</speak>"), /<voice/);
    assert.match(validateSsml("<speak><voice name='x'>" + "a".repeat(9000) + "</voice></speak>"), /8KB/);
});
