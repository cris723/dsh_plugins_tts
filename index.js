/**
 * 大肥鱼语音播放：Host 半边。
 *
 * 注册一个需要登录态的本地朗读路由。每次请求从 Session 日志中读取一条已完成的
 * 助手消息，把 Markdown 转成口语文本并切块，再调用大肥鱼 TTS 云端合成接口返回
 * 一段 MP3。可选的自动语气标签默认关闭，只有设置里显式开启时才插入。
 * 密钥只在 Host 端读取，不发送到客户端。
 */

import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const ROUTE = '/dafeiyu-tts/audio';
const WINDOW = 256;
const PART_LIMIT = 160;
const UPSTREAM_TIMEOUT_MS = 45000;
const CLOUD_BASE_URL = 'https://tts.licoai.tech/tts-api';
const DEFAULT_VOICE = 'deepseek';
export const TONE_STYLE = 'loli-playful';
export const LITE_TONE_STYLE = 'loli-lite';
export const DEFAULT_TONE_STYLE = 'off';
export const TONE_SPEED_FACTOR = 1.04;

const TONE_TAGS = Object.freeze({
  soft: '[soft tone]',
  giggle: '[轻笑]',
  titter: '[偷笑]',
  giggles: '[giggles]',
  kiss: '[亲亲]',
  gasp: '[gasps]',
  think: '[嗯]',
  slow: '[slow]',
});
const TONE_CUES = Object.freeze({
  playful: /(嘿嘿|嘻嘻|哼哼|才不|才不是|略略|摸鱼|偷懒|逗你|骗你的|不告诉你|小秘密)/u,
  affection: /(亲亲|么么|啵啵|抱抱|贴贴)/u,
  surprise: /(哇塞|哇哦|天哪|居然|竟然|不会吧|真的吗|咦|诶)/u,
  cheerful: /(你好|嗨|哈喽|早安|早上好|午安|晚上好|晚安|开工|冲呀|好耶|太棒|太好啦|当然|没问题|可以呀|好呀|好嘞)/u,
});

/**
 * 默认关闭（"off"）；settings.json 里显式写 "loli-playful" 或 "loli-lite"
 * 才启用对应的自动语气标签与语速微调。服务端没有独立的年龄/音色提示词，
 * 这里只在开启时使用官方文档列出的正文标签。
 */
export function normalizeToneStyle(value) {
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === TONE_STYLE || normalized === 'playful') return TONE_STYLE;
    if (normalized === LITE_TONE_STYLE || normalized === 'soft') return LITE_TONE_STYLE;
  }
  return DEFAULT_TONE_STYLE;
}

/** 只有显式开启语气风格才把语速轻微提高 4%；默认保持用户设置的语速，并限制在接口允许的 0.5–2.0。 */
export function effectiveSpeed(baseSpeed, toneStyle = DEFAULT_TONE_STYLE) {
  const raw = Number.isFinite(baseSpeed) ? Math.min(2, Math.max(0.5, baseSpeed)) : 1;
  if (normalizeToneStyle(toneStyle) === 'off') return raw;
  return Math.min(2, Math.max(0.5, Number((raw * TONE_SPEED_FACTOR).toFixed(2))));
}

function sentenceKind(sentence) {
  if (TONE_CUES.playful.test(sentence)) return 'playful';
  if (TONE_CUES.affection.test(sentence)) return 'affection';
  if (TONE_CUES.surprise.test(sentence)) return 'surprise';
  if (/[？?]\s*["'”’）」』】\]]*$/u.test(sentence)) return 'question';
  if (/[！!]\s*["'”’）」』】\]]*$/u.test(sentence) || TONE_CUES.cheerful.test(sentence)) return 'cheerful';
  return 'neutral';
}

/** 按中文句末标点和换行拆句，保留标点与闭合引号；纯标点片段并回相邻句子。 */
export function splitSentences(text) {
  const input = String(text ?? '').trim();
  if (!input) return [];
  const sentences = [];
  const enders = new Set([...'。！？!?；;…']);
  let pending = '';
  let start = 0;
  const push = (piece) => {
    if (!piece) return;
    if (/[\p{L}\p{N}]/u.test(piece)) {
      sentences.push(pending + piece);
      pending = '';
    } else if (sentences.length > 0) {
      sentences[sentences.length - 1] += piece;
    } else {
      pending += piece;
    }
  };
  for (let index = 0; index < input.length; index++) {
    if (!enders.has(input[index]) && input[index] !== '\n') continue;
    let end = index + 1;
    while (end < input.length && (enders.has(input[end]) || input[end] === '～' || input[end] === '~')) end++;
    while (end < input.length && /["'”’）)】」』]/.test(input[end])) end++;
    push(input.slice(start, end).replace(/\n/g, ' ').trim());
    start = end;
    index = end - 1;
  }
  const rest = input.slice(start).replace(/\n/g, ' ').trim();
  if (rest) push(rest);
  if (sentences.length === 0) return pending ? [pending] : [];
  if (pending) sentences[0] = pending + sentences[0];
  return sentences;
}

/**
 * 可选的语气标签：仅在 toneStyle 显式设为 loli-playful 或 loli-lite 时启用。
 * 在正文中插入官方支持的语气标签，默认关闭时原样返回。
 * 只加标签，不改写说话内容；每块正文最多两个内部情绪标签，避免过密。
 */
export function styleSpeechPart(text, options = {}) {
  const toneStyle = normalizeToneStyle(options.toneStyle);
  const raw = String(text ?? '').trim();
  if (!raw || toneStyle === 'off') return raw;
  if (!/[\p{L}\p{N}]/u.test(raw)) return raw;
  const sentences = splitSentences(raw);
  if (sentences.length === 0) return raw;
  const kinds = sentences.map(sentenceKind);

  const opener = [TONE_TAGS.soft];
  const first = kinds[0];
  const has = (kind) => kinds.includes(kind);
  if (toneStyle === TONE_STYLE) {
    opener.push(TONE_TAGS.titter);
    if (first === 'affection') opener.push(TONE_TAGS.kiss);
    else if (first === 'surprise') opener.push(TONE_TAGS.gasp);
    else if (first === 'question') opener.push(TONE_TAGS.think);
  } else if (first === 'affection') opener.push(TONE_TAGS.kiss);
  else if (has('playful')) opener.push(TONE_TAGS.titter);
  else if (has('affection') || has('cheerful')) opener.push(TONE_TAGS.giggle);
  else if (first === 'surprise') opener.push(TONE_TAGS.gasp);
  else if (first === 'question') opener.push(TONE_TAGS.think);

  const parts = [opener.join(' '), sentences[0]];
  let interior = 0;
  let usedKiss = opener.includes(TONE_TAGS.kiss);
  let usedGasp = opener.includes(TONE_TAGS.gasp);
  let usedThink = opener.includes(TONE_TAGS.think);
  let usedTitter = false;
  let usedGiggle = false;
  for (let index = 1; index < sentences.length; index++) {
    const kind = kinds[index];
    let tag = null;
    if (interior < 2) {
      if (kind === 'playful' && !usedTitter) {
        tag = opener.includes(TONE_TAGS.titter) ? TONE_TAGS.giggles : TONE_TAGS.titter;
        usedTitter = true;
      } else if (kind === 'affection' && !usedKiss) {
        tag = TONE_TAGS.kiss;
        usedKiss = true;
      } else if (kind === 'surprise' && !usedGasp) {
        tag = TONE_TAGS.gasp;
        usedGasp = true;
      } else if (kind === 'question' && !usedThink) {
        tag = TONE_TAGS.think;
        usedThink = true;
      } else if (kind === 'cheerful' && !usedGiggle) {
        tag = opener.includes(TONE_TAGS.giggle) ? TONE_TAGS.giggles : TONE_TAGS.giggle;
        usedGiggle = true;
      } else if (kind === 'neutral' && index === sentences.length - 1 && raw.length >= 40 && interior === 0) {
        tag = TONE_TAGS.slow;
      }
    }
    if (tag !== null) {
      parts.push(tag);
      interior += 1;
    }
    parts.push(sentences[index]);
  }
  return parts.join(' ');
}

export const inject = ['webServer', 'sessions', 'sessionPersistence'];

export function apply(ctx) {
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: ROUTE,
    auth: 'required',
    resource: (request, peer) => {
      if (peer !== undefined && peer.principal !== undefined && peer.principal.kind !== 'owner') {
        return jsonResponse(403, { error: 'forbidden' });
      }
      return handleRequest(ctx, request);
    },
  }), 'dafeiyu-tts: audio route');
}

async function handleRequest(ctx, request) {
  if (request.method !== 'GET') {
    return jsonResponse(405, { error: 'method-not-allowed' }, { Allow: 'GET' });
  }
  const url = new URL(request.url, 'http://dafeiyu-tts.local');
  const sessionId = url.searchParams.get('sessionId') ?? '';
  const messageId = url.searchParams.get('messageId') ?? '';
  const part = Number(url.searchParams.get('part') ?? '0');
  if (!sessionId || !messageId || !Number.isInteger(part) || part < 0 || part > 1000) {
    return jsonResponse(400, { error: 'bad-request' });
  }

  let reply;
  try {
    reply = await readReply(ctx, sessionId, messageId, request.signal);
  } catch (error) {
    if (request.signal.aborted) return jsonResponse(499, { error: 'aborted' });
    return jsonResponse(502, { error: 'read-failed', reason: messageOf(error) });
  }
  if (reply === undefined) return jsonResponse(404, { error: 'message-not-found' });

  const text = speechText(reply.markdown);
  if (!text) return jsonResponse(422, { error: 'no-text' });
  const parts = splitParts(text);
  if (part >= parts.length) return jsonResponse(400, { error: 'bad-part' });

  const settings = loadDafeiyuSettings();
  const apiKey = String(settings.apiKey || process.env.DAFEIYU_TTS_API_KEY || '').trim();
  if (!apiKey) return jsonResponse(401, { error: 'not-configured' });
  const baseUrl = String(settings.baseUrl || CLOUD_BASE_URL).trim().replace(/\/+$/, '');
  const voice = String(settings.defaultVoice || DEFAULT_VOICE).trim().slice(0, 64) || DEFAULT_VOICE;
  const rawSpeed = Number(settings.speed);
  const toneStyle = normalizeToneStyle(settings.toneStyle);
  const speed = effectiveSpeed(rawSpeed, toneStyle);
  const styledText = styleSpeechPart(parts[part], { toneStyle });

  let audio;
  try {
    audio = await synthesize(baseUrl, apiKey, styledText, voice, speed, request.signal);
  } catch (error) {
    if (request.signal.aborted || (error !== null && typeof error === 'object' && error.name === 'AbortError')) {
      return jsonResponse(499, { error: 'aborted' });
    }
    if (error instanceof CloudError) {
      return jsonResponse(error.status, { error: error.code, reason: error.message });
    }
    if (error !== null && typeof error === 'object' && error.name === 'TimeoutError') {
      return jsonResponse(504, { error: 'timeout' });
    }
    return jsonResponse(502, { error: 'synthesis-failed', reason: messageOf(error) });
  }
  return new Response(audio, {
    status: 200,
    headers: {
      'Content-Type': 'audio/mpeg',
      'Content-Length': String(audio.length),
      'Cache-Control': 'private, max-age=300',
      'X-Content-Type-Options': 'nosniff',
      'X-Dafeiyu-Parts': String(parts.length),
      'X-Dafeiyu-Part': String(part),
      'X-Dafeiyu-Voice': voice,
      'X-Dafeiyu-Tone': toneStyle,
    },
  });
}

class CloudError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'CloudError';
    this.status = status;
    this.code = code;
  }
}

function loadDafeiyuSettings() {
  try {
    const home = process.env.DSH_HOME || join(homedir(), '.dsh');
    const raw = readFileSync(join(home, 'dafeiyu-tts', 'settings.json'), 'utf8');
    const parsed = JSON.parse(raw);
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/** 调用大肥鱼 TTS 云端合成接口；凭据只出现在 Host 到云端的请求头里。 */
async function synthesize(baseUrl, apiKey, text, voice, speed, signal) {
  let response;
  try {
    response = await fetch(baseUrl + '/v1/speech', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json; charset=utf-8',
        'Accept': 'audio/mpeg',
      },
      body: JSON.stringify({ text, voice, format: 'mp3', speed, sanitize: true }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)]),
    });
  } catch (error) {
    if (signal.aborted) {
      const aborted = new Error('aborted');
      aborted.name = 'AbortError';
      throw aborted;
    }
    if (error !== null && typeof error === 'object' && error.name === 'TimeoutError') {
      throw new CloudError(504, 'timeout', 'dafeiyu-tts request timed out');
    }
    throw new CloudError(502, 'network', messageOf(error));
  }
  if (!response.ok) {
    let code = '';
    try {
      const payload = await response.json();
      code = String(payload?.error?.code || payload?.error || '');
    } catch { /* non-JSON error body */ }
    if (response.status === 401) throw new CloudError(401, 'invalid-key', 'invalid API key');
    if (response.status === 402) throw new CloudError(402, 'quota-exhausted', code || 'plan exhausted');
    if (response.status === 429 || response.status === 503) throw new CloudError(503, 'busy', code || 'service busy');
    throw new CloudError(502, 'synthesis-failed', `upstream ${response.status}${code ? ' ' + code : ''}`);
  }
  const type = response.headers.get('content-type') ?? '';
  let audio;
  try {
    audio = Buffer.from(await response.arrayBuffer());
  } catch (error) {
    if (signal.aborted) {
      const aborted = new Error('aborted');
      aborted.name = 'AbortError';
      throw aborted;
    }
    throw new CloudError(502, 'synthesis-failed', messageOf(error));
  }
  if (!/audio|octet-stream/i.test(type) || audio.length < 512) {
    throw new CloudError(502, 'synthesis-failed', 'upstream did not return audio');
  }
  return audio;
}

function jsonResponse(status, body, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extra,
    },
  });
}

function messageOf(error) {
  return error instanceof Error ? error.message : String(error);
}

function replyIn(events, messageId) {
  for (const event of events) {
    if (event.type !== 'assistant/message' || event.data.message.id !== messageId) continue;
    return {
      seq: event.seq,
      markdown: event.data.message.content.flatMap(block => block.type === 'text' ? [block.text] : []).join(''),
    };
  }
  return undefined;
}

/** 从存储中按消息 id 找到最近的那条助手消息，读法与官方朗读插件一致。 */
async function readReply(ctx, sessionId, messageId, signal) {
  const live = ctx.sessions.get(sessionId);
  const stored = live === undefined ? await ctx.sessionPersistence.stat(sessionId) : undefined;
  if (live === undefined && stored === undefined) return undefined;
  if (live !== undefined) await ctx.sessions.flush(live);
  await using handle = await ctx.sessionPersistence.open(sessionId, 'read');
  const length = live?.seq ?? stored?.eventCount;
  if (length !== undefined) {
    for (let stop = length; stop > 0; stop -= WINDOW) {
      const from = Math.max(0, stop - WINDOW);
      const found = replyIn((await handle.read(from, stop - from, { signal })).events, messageId);
      if (found !== undefined) return found;
    }
    return undefined;
  }
  for (let from = 0; ; from += WINDOW) {
    const { events } = await handle.read(from, WINDOW, { signal });
    const found = replyIn(events, messageId);
    if (found !== undefined || events.length < WINDOW) return found;
  }
}

/**
 * 把回复 Markdown 转成适合朗读的纯文本。
 * 段落、标题、列表、引用保留文字；围栏代码块、表格、图片、HTML 标签、公式和裸网址跳过。
 */
export function speechText(markdown) {
  let text = String(markdown ?? '').replace(/\r\n?/g, '\n');
  text = text.replace(/```[\s\S]*?```/g, ' ').replace(/~~~[\s\S]*?~~~/g, ' ');
  text = text.replace(/\$\$[\s\S]*?\$\$/g, ' ');
  text = text.replace(/<!--[\s\S]*?-->/g, ' ');
  text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ');
  text = text.replace(/\[([^\]]+)\]\((?:[^()]|\([^)]*\))*\)/g, '$1');
  text = text.replace(/<\/?[A-Za-z][^>]*>/g, ' ');

  const kept = [];
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('|') && trimmed.includes('|')) continue;
    if (/^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(trimmed)) continue;
    kept.push(line);
  }
  text = kept.join('\n');

  text = text.replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, '');
  text = text.replace(/^[ \t]{0,3}>[ \t]?/gm, '');
  text = text.replace(/^[ \t]*[-*+][ \t]+/gm, '');
  text = text.replace(/^[ \t]*\d+[.)][ \t]+/gm, '');
  text = text.replace(/^[ \t]*([-*_][ \t]*){3,}$/gm, '');
  text = text.replace(/^[ \t]*\[\^[^\]]+\]:.*$/gm, '');
  text = text.replace(/^[ \t]*\[[^\]]+\]:[ \t]*\S+.*$/gm, '');
  text = text.replace(/`+/g, '');
  text = text.replace(/[*~]+/g, '');
  text = text.replace(/(^|[^\w])_{1,2}([^_\n]+?)_{1,2}(?=[^\w]|$)/g, '$1$2');
  text = text.replace(/\\([\\`*_{}\[\]()#+\-.!>])/g, '$1');
  text = text
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
  text = text.replace(/https?:\/\/[^\s<>)]+/g, '');
  text = text.replace(/[ \t]+/g, ' ');
  text = text.replace(/ *\n */g, '\n');
  text = text.replace(/\n{2,}/g, '\n');
  return text.trim();
}

/** 按口播长度切块，优先在句末或标点处断开，避免把一段话交给过长的单次请求。 */
export function splitParts(text, limit = PART_LIMIT) {
  const parts = [];
  let rest = String(text ?? '').trim();
  const strong = '。！？；';
  const weak = '，,、：:）)】」。';
  while (rest.length > limit) {
    const window = rest.slice(0, limit);
    let cut = -1;
    for (let i = window.length - 1; i >= Math.floor(limit * 0.5); i--) {
      const ch = window[i];
      if (strong.includes(ch)) { cut = i + 1; break; }
      if ('.!?;'.includes(ch)) {
        const next = window[i + 1];
        if (next === undefined || !/[A-Za-z0-9]/.test(next)) { cut = i + 1; break; }
      }
    }
    if (cut <= 0) {
      for (let i = window.length - 1; i >= Math.floor(limit * 0.55); i--) {
        if (weak.includes(window[i])) { cut = i + 1; break; }
      }
    }
    if (cut <= 0) {
      for (let i = window.length - 1; i >= Math.floor(limit * 0.55); i--) {
        if (window[i] === ' ') { cut = i + 1; break; }
      }
    }
    if (cut <= 0) {
      cut = limit;
      const code = rest.charCodeAt(cut - 1);
      if (code >= 0xD800 && code <= 0xDBFF) cut -= 1;
    }
    const piece = rest.slice(0, cut).trim();
    if (piece) parts.push(piece);
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}
