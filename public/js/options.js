// Option lists for the TTS form. Values are sent to the API unchanged.
// Voice entry: [shortName, displayName, gender 'f'|'m', trait key (zh only) or region tag]
export const VOICE_GROUPS = [
    { lang: 'zh', voices: [
        ['zh-CN-XiaoxiaoNeural', '晓晓 Xiaoxiao', 'f', 'gentle'], ['zh-CN-YunxiNeural', '云希 Yunxi', 'm', 'clear'],
        ['zh-CN-YunyangNeural', '云扬 Yunyang', 'm', 'sunny'], ['zh-CN-XiaoyiNeural', '晓伊 Xiaoyi', 'f', 'sweet'],
        ['zh-CN-YunjianNeural', '云健 Yunjian', 'm', 'steady'], ['zh-CN-XiaochenNeural', '晓辰 Xiaochen', 'f', 'intellectual'],
        ['zh-CN-XiaohanNeural', '晓涵 Xiaohan', 'f', 'elegant'], ['zh-CN-XiaomengNeural', '晓梦 Xiaomeng', 'f', 'dreamy'],
        ['zh-CN-XiaomoNeural', '晓墨 Xiaomo', 'f', 'artistic'], ['zh-CN-XiaoqiuNeural', '晓秋 Xiaoqiu', 'f', 'mature'],
        ['zh-CN-XiaoruiNeural', '晓睿 Xiaorui', 'f', 'wise'], ['zh-CN-XiaoshuangNeural', '晓双 Xiaoshuang', 'f', 'lively'],
        ['zh-CN-XiaoxuanNeural', '晓萱 Xiaoxuan', 'f', 'fresh'], ['zh-CN-XiaoyanNeural', '晓颜 Xiaoyan', 'f', 'soft'],
        ['zh-CN-XiaoyouNeural', '晓悠 Xiaoyou', 'f', 'melodious'], ['zh-CN-XiaozhenNeural', '晓甄 Xiaozhen', 'f', 'dignified'],
        ['zh-CN-YunfengNeural', '云枫 Yunfeng', 'm', 'magnetic'], ['zh-CN-YunhaoNeural', '云皓 Yunhao', 'm', 'bold'],
        ['zh-CN-YunxiaNeural', '云夏 Yunxia', 'm', 'passionate'], ['zh-CN-YunyeNeural', '云野 Yunye', 'm', 'wild'],
        ['zh-CN-YunzeNeural', '云泽 Yunze', 'm', 'deep']
    ] },
    { lang: 'en', voices: [
        ['en-US-JennyNeural', 'Jenny', 'f', 'US'], ['en-US-GuyNeural', 'Guy', 'm', 'US'], ['en-US-AriaNeural', 'Aria', 'f', 'US'],
        ['en-US-DavisNeural', 'Davis', 'm', 'US'], ['en-US-AmberNeural', 'Amber', 'f', 'US'], ['en-US-AnaNeural', 'Ana', 'f', 'US · child'],
        ['en-US-AndrewNeural', 'Andrew', 'm', 'US'], ['en-US-AshleyNeural', 'Ashley', 'f', 'US'], ['en-US-BrandonNeural', 'Brandon', 'm', 'US'],
        ['en-US-ChristopherNeural', 'Christopher', 'm', 'US'], ['en-US-CoraNeural', 'Cora', 'f', 'US'], ['en-US-ElizabethNeural', 'Elizabeth', 'f', 'US'],
        ['en-US-EricNeural', 'Eric', 'm', 'US'], ['en-US-JacobNeural', 'Jacob', 'm', 'US'], ['en-US-JaneNeural', 'Jane', 'f', 'US'],
        ['en-US-JasonNeural', 'Jason', 'm', 'US'], ['en-US-MichelleNeural', 'Michelle', 'f', 'US'], ['en-US-MonicaNeural', 'Monica', 'f', 'US'],
        ['en-US-NancyNeural', 'Nancy', 'f', 'US'], ['en-US-RogerNeural', 'Roger', 'm', 'US'], ['en-US-SaraNeural', 'Sara', 'f', 'US'],
        ['en-US-SteffanNeural', 'Steffan', 'm', 'US'], ['en-US-TonyNeural', 'Tony', 'm', 'US'],
        ['en-GB-SoniaNeural', 'Sonia', 'f', 'UK'], ['en-GB-RyanNeural', 'Ryan', 'm', 'UK'], ['en-GB-LibbyNeural', 'Libby', 'f', 'UK'],
        ['en-GB-MaisieNeural', 'Maisie', 'f', 'UK · child'], ['en-AU-NatashaNeural', 'Natasha', 'f', 'AU'], ['en-AU-WilliamNeural', 'William', 'm', 'AU']
    ] },
    { lang: 'ja', voices: [
        ['ja-JP-NanamiNeural', 'Nanami 七海', 'f'], ['ja-JP-KeitaNeural', 'Keita 圭太', 'm'], ['ja-JP-AoiNeural', 'Aoi 葵', 'f'],
        ['ja-JP-DaichiNeural', 'Daichi 大地', 'm'], ['ja-JP-MayuNeural', 'Mayu 真由', 'f'], ['ja-JP-NaokiNeural', 'Naoki 直樹', 'm'],
        ['ja-JP-ShioriNeural', 'Shiori 栞', 'f']
    ] },
    { lang: 'ko', voices: [
        ['ko-KR-SunHiNeural', 'SunHi 선희', 'f'], ['ko-KR-InJoonNeural', 'InJoon 인준', 'm'], ['ko-KR-BongJinNeural', 'BongJin 봉진', 'm'],
        ['ko-KR-GookMinNeural', 'GookMin 국민', 'm'], ['ko-KR-JiMinNeural', 'JiMin 지민', 'f'], ['ko-KR-SeoHyeonNeural', 'SeoHyeon 서현', 'f'],
        ['ko-KR-SoonBokNeural', 'SoonBok 순복', 'f'], ['ko-KR-YuJinNeural', 'YuJin 유진', 'f']
    ] },
    { lang: 'fr', voices: [
        ['fr-FR-DeniseNeural', 'Denise', 'f'], ['fr-FR-HenriNeural', 'Henri', 'm'], ['fr-FR-EloiseNeural', 'Eloise', 'f'],
        ['fr-FR-AlainNeural', 'Alain', 'm'], ['fr-FR-BrigitteNeural', 'Brigitte', 'f'], ['fr-FR-CelesteNeural', 'Celeste', 'f'],
        ['fr-FR-ClaudeNeural', 'Claude', 'm'], ['fr-FR-CoraliNeural', 'Corali', 'f'], ['fr-FR-JacquelineNeural', 'Jacqueline', 'f'],
        ['fr-FR-JeromeNeural', 'Jerome', 'm'], ['fr-FR-JosephineNeural', 'Josephine', 'f'], ['fr-FR-MauriceNeural', 'Maurice', 'm'],
        ['fr-FR-YvesNeural', 'Yves', 'm'], ['fr-FR-YvetteNeural', 'Yvette', 'f']
    ] },
    { lang: 'de', voices: [
        ['de-DE-KatjaNeural', 'Katja', 'f'], ['de-DE-ConradNeural', 'Conrad', 'm'], ['de-DE-AmalaNeural', 'Amala', 'f'],
        ['de-DE-BerndNeural', 'Bernd', 'm'], ['de-DE-ChristophNeural', 'Christoph', 'm'], ['de-DE-ElkeNeural', 'Elke', 'f'],
        ['de-DE-GiselaNeural', 'Gisela', 'f'], ['de-DE-KasperNeural', 'Kasper', 'm'], ['de-DE-KillianNeural', 'Killian', 'm'],
        ['de-DE-KlarissaNeural', 'Klarissa', 'f'], ['de-DE-KlausNeural', 'Klaus', 'm'], ['de-DE-LouisaNeural', 'Louisa', 'f'],
        ['de-DE-MajaNeural', 'Maja', 'f'], ['de-DE-RalfNeural', 'Ralf', 'm'], ['de-DE-TanjaNeural', 'Tanja', 'f']
    ] },
    { lang: 'es', voices: [
        ['es-ES-ElviraNeural', 'Elvira', 'f'], ['es-ES-AlvaroNeural', 'Alvaro', 'm'], ['es-ES-AbrilNeural', 'Abril', 'f'],
        ['es-ES-ArnauNeural', 'Arnau', 'm'], ['es-ES-DarioNeural', 'Dario', 'm'], ['es-ES-EliasNeural', 'Elias', 'm'],
        ['es-ES-EstrellaNeural', 'Estrella', 'f'], ['es-ES-IreneNeural', 'Irene', 'f'], ['es-ES-LaiaNeural', 'Laia', 'f'],
        ['es-ES-LiaNeural', 'Lia', 'f'], ['es-ES-NilNeural', 'Nil', 'm'], ['es-ES-SaulNeural', 'Saul', 'm'],
        ['es-ES-TeoNeural', 'Teo', 'm'], ['es-ES-TrianaNeural', 'Triana', 'f'], ['es-ES-VeraNeural', 'Vera', 'f'],
        ['es-MX-DaliaNeural', 'Dalia', 'f', 'MX'], ['es-MX-JorgeNeural', 'Jorge', 'm', 'MX']
    ] },
    { lang: 'ru', voices: [
        ['ru-RU-SvetlanaNeural', 'Svetlana Светлана', 'f'], ['ru-RU-DmitryNeural', 'Dmitry Дмитрий', 'm'], ['ru-RU-DariyaNeural', 'Dariya Дарья', 'f']
    ] }
];

export const SPEED = { min: 0.25, max: 3, step: 0.05, presets: [0.5, 0.75, 1, 1.5, 2] };
export const PITCH = { min: -50, max: 50, step: 1, presets: [-50, -25, 0, 25, 50] };
export const STYLES = ['general', 'assistant', 'chat', 'customerservice', 'newscast', 'affectionate', 'calm', 'cheerful', 'gentle', 'lyrical', 'serious'];

export const DEFAULTS = { voice: 'zh-CN-XiaoxiaoNeural', speed: 1, pitch: 0, style: 'general' };

// Must match the backend limits in src/tts.js and src/upload.js
export const MAX_CHUNKS = 40;
// Mirrors chunkSizeFor() in src/tts.js: ~8 parallel segments of 300–1500 chars
export function estimateChunks(length) {
    if (length <= 300) return 1;
    return Math.ceil(length / Math.min(1500, Math.max(300, Math.ceil(length / 8))));
}
export const SSML_MAX_BYTES = 8 * 1024;
export const TXT_MAX_BYTES = 500 * 1024;
export const AUDIO_MAX_BYTES = 10 * 1024 * 1024;
export const AUDIO_EXT = /\.(mp3|wav|m4a|flac|aac|ogg|webm|amr|3gp)$/i;
export const AUDIO_TYPES = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/m4a', 'audio/flac', 'audio/aac', 'audio/ogg', 'audio/webm', 'audio/amr', 'audio/3gpp'];

export const SSML_EXAMPLE = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="http://www.w3.org/2001/mstts" xml:lang="zh-CN">
  <voice name="zh-CN-XiaoxiaoNeural">
    <mstts:express-as style="cheerful">
      欢迎使用 VoiceCraft！
    </mstts:express-as>
    <break time="500ms"/>
    <prosody rate="-10%" pitch="+5Hz">这一句会说得慢一点，音调高一点。</prosody>
    电话号码是 <say-as interpret-as="telephone">13800138000</say-as>。
  </voice>
</speak>`;
