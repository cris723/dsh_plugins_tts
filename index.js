/**
 * 大肥鱼语音播放：Host 半边。
 *
 * 注册一个需要登录态的本地朗读路由。每次请求从 Session 日志中读取一条已完成的
 * 助手消息，把 Markdown 转成口语文本并切块，再调用大肥鱼 TTS 云端合成接口
 * （默认 deepseek 音色）返回一段 MP3。密钥只在 Host 端读取，不发送到客户端。
 */

import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const ROUTE = '/dafeiyu-tts/audio';
const WINDOW = 256;
const PART_LIMIT = 90;
const UPSTREAM_TIMEOUT_MS = 45000;
const CLOUD_BASE_URL = 'https://tts.licoai.tech/tts-api';
const DEFAULT_VOICE = 'deepseek';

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
  const speed = Number.isFinite(rawSpeed) ? Math.min(2, Math.max(0.5, rawSpeed)) : 1;

  let audio;
  try {
    audio = await synthesize(baseUrl, apiKey, parts[part], voice, speed, request.signal);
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
