import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SOURCE = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
const settle = async () => {
  for (let i = 0; i < 6; i++) await new Promise(resolve => setImmediate(resolve));
};

function createHarness(parts, decodePeak = 0.08) {
  const requests = [];
  const sources = [];
  const gains = [];
  const destination = {};
  let loader;
  const registrations = {};

  class FakeAudioContext {
    constructor() {
      this.state = 'running';
      this.destination = destination;
    }

    createBufferSource() {
      const source = {
        buffer: null,
        onended: null,
        started: false,
        stopped: false,
        connections: [],
        connect(target) { this.connections.push(target); },
        start() { this.started = true; },
        stop() { this.stopped = true; },
      };
      sources.push(source);
      return source;
    }

    createGain() {
      const node = {
        gain: { value: 1 },
        connections: [],
        connect(target) { this.connections.push(target); },
      };
      gains.push(node);
      return node;
    }

    decodeAudioData() {
      const samples = new Float32Array([decodePeak, -decodePeak / 2, decodePeak / 4, 0]);
      return Promise.resolve({
        duration: 5,
        numberOfChannels: 1,
        getChannelData() { return samples; },
      });
    }

    resume() {
      return Promise.resolve();
    }

    close() {
      return Promise.resolve();
    }
  }

  const sandbox = {
    window: {
      AudioContext: FakeAudioContext,
      __ModuleLoader__: {
        load(definition) {
          loader = definition;
        },
      },
    },
    document: {
      createElement() {
        return { setAttribute() {}, textContent: '', remove() {} };
      },
      head: { appendChild() {} },
    },
    localStorage: {
      getItem() { return null; },
      setItem() {},
    },
    fetch: async (url, init) => {
      const parsed = new URL(url, 'http://dafeiyu-tts.local');
      requests.push({ part: Number(parsed.searchParams.get('part')), signal: init.signal });
      return {
        ok: true,
        status: 200,
        headers: { get(name) { return name === 'X-Dafeiyu-Parts' ? String(parts) : null; } },
        arrayBuffer: async () => new ArrayBuffer(1024),
      };
    },
    URLSearchParams,
    AbortController,
    console,
    setTimeout,
    clearTimeout,
  };

  vm.runInNewContext(SOURCE, sandbox, { filename: 'client.js' });
  assert.equal(loader.id, '@local/dsh-dafeiyu-tts');
  const plugin = loader.factory(() => ({
    createElement() { return {}; },
  }));
  plugin.apply({
    effect(effect) {
      effect();
    },
    locale: { register() { return () => {}; } },
    slots: {
      inject(_name, callback) {
        return callback();
      },
      register(registration, component) {
        registrations[registration.name] = { registration, component };
        return () => {};
      },
    },
  });
  const dock = registrations['conversation.composer.dock'];
  assert.ok(dock);
  const injected = dock.registration.inject('session-1');
  return {
    injected,
    requests,
    sources,
    gains,
    destination,
    playerState: () => injected.hooks.player.getSnapshot(),
  };
}

test('开始播放第一段时就并行预取后两段音频', async () => {
  const harness = createHarness(4);
  harness.injected.autoPlay('message-1');
  await settle();

  assert.equal(harness.playerState().active.phase, 'playing');
  assert.equal(harness.sources.length, 1);
  assert.equal(harness.sources[0].started, true);
  assert.deepEqual(harness.requests.map(request => request.part), [0, 1, 2]);
});

test('预取后的后续分段按顺序连续播放且不重复请求', async () => {
  const harness = createHarness(4);
  harness.injected.autoPlay('message-1');
  await settle();

  for (let index = 0; index < 4; index++) {
    assert.ok(harness.sources[index], `第 ${index + 1} 段应已开始播放`);
    harness.sources[index].onended();
    await settle();
  }

  assert.equal(harness.sources.length, 4);
  assert.ok(harness.sources.every(source => source.started === true));
  assert.deepEqual(harness.requests.map(request => request.part), [0, 1, 2, 3]);
  assert.equal(harness.playerState().active, null);
});

test('小音量语音按峰值自动提升到目标电平', async () => {
  const harness = createHarness(1, 0.08);
  harness.injected.autoPlay('message-1');
  await settle();

  assert.equal(harness.gains.length, 1);
  assert.ok(Math.abs(harness.gains[0].gain.value - 10) < 1e-6);
  assert.equal(harness.sources[0].connections[0], harness.gains[0]);
  assert.equal(harness.gains[0].connections[0], harness.destination);
});

test('本来较响的语音不会被放大到削波', async () => {
  const harness = createHarness(1, 0.95);
  harness.injected.autoPlay('message-1');
  await settle();

  assert.ok(harness.gains[0].gain.value < 1);
  assert.ok(harness.gains[0].gain.value <= 0.8 / 0.95 + 1e-6);
});

test('极低峰值的增益最多放大 16 倍', async () => {
  const harness = createHarness(1, 0.01);
  harness.injected.autoPlay('message-1');
  await settle();

  assert.equal(harness.gains[0].gain.value, 16);
});
