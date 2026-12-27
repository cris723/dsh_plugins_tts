import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SOURCE = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));

function createAudioContextClass(contexts) {
  return class FakeAudioContext {
    constructor() {
      this.state = 'running';
      this.destination = {};
      this.closed = false;
      this.sources = [];
      contexts.push(this);
    }

    createBufferSource() {
      const source = {
        buffer: null,
        onended: null,
        started: false,
        stopped: false,
        connect() {},
        start() { this.started = true; },
        stop() { this.stopped = true; },
      };
      this.sources.push(source);
      return source;
    }

    async decodeAudioData() {
      return { duration: 10 };
    }

    resume() {
      return Promise.resolve();
    }

    async close() {
      this.closed = true;
    }
  };
}

function createHarness({ fetch } = {}) {
  const audioContexts = [];
  const fetchCalls = [];
  let dock;
  let loader;
  let cursor = 0;
  let pendingEffects = [];
  let phase = 'plain';
  let chat = { order: [], nodes: new Map() };
  const hookValues = [];

  // PlayerDock 只用到 useRef/useEffect；这里提供最小的 Hook 运行时，驱动真实组件函数。
  const React = {
    createElement(type, props, ...children) {
      return { type, props, children };
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in hookValues)) hookValues[index] = { current: initial };
      return hookValues[index];
    },
    useEffect(effect, deps) {
      pendingEffects.push({ index: cursor++, effect, deps });
    },
  };

  const sandbox = {
    window: {
      AudioContext: createAudioContextClass(audioContexts),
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
    fetch: fetch ?? (async (url, init) => {
      fetchCalls.push({ url, signal: init.signal });
      return {
        ok: true,
        status: 200,
        headers: { get(name) { return name === 'X-Dafeiyu-Parts' ? '1' : null; } },
        arrayBuffer: async () => new ArrayBuffer(1024),
      };
    }),
    URLSearchParams,
    AbortController,
    console,
    setTimeout,
    clearTimeout,
  };

  vm.runInNewContext(SOURCE, sandbox, { filename: 'client.js' });
  assert.equal(loader.id, '@local/dsh-dafeiyu-tts');
  const plugin = loader.factory(name => {
    assert.equal(name, 'react');
    return React;
  });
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
        if (registration.name === 'conversation.composer.dock') dock = { registration, component };
        return () => {};
      },
    },
  });
  assert.ok(dock);

  const injected = dock.registration.inject('session-1');
  const props = {
    ...injected,
    usePlayer: selector => selector(injected.hooks.player.getSnapshot()),
    useChat: selector => selector(chat),
    useSession: selector => selector({ openState: 'open' }),
    useInput: selector => selector({ phase }),
    t: key => key,
  };

  function setChat({
    messageId = null, kind = 'user', anchorSeq = 1, assistantId = null, assistantAnchorSeq = 2,
  } = {}) {
    const order = [];
    const nodes = new Map();
    if (messageId !== null) {
      nodes.set('message', { kind, anchorSeq, data: { messageId } });
      order.push('message');
    }
    if (assistantId !== null) {
      nodes.set('tail', {
        kind: 'turn-tail',
        anchorSeq: assistantAnchorSeq,
        data: { closing: { finalNode: { messageId: assistantId } } },
      });
      order.push('tail');
    }
    chat = { order, nodes };
  }

  function depsChanged(previous, next) {
    return previous === undefined || next === undefined
      || previous.length !== next.length
      || previous.some((value, index) => !Object.is(value, next[index]));
  }

  function render(nextPhase = phase) {
    phase = nextPhase;
    cursor = 0;
    pendingEffects = [];
    const tree = dock.component(props);
    for (const entry of pendingEffects) {
      const effectState = hookValues[entry.index + 1000] ?? {};
      if (depsChanged(effectState.deps, entry.deps)) {
        if (typeof effectState.cleanup === 'function') effectState.cleanup();
        hookValues[entry.index + 1000] = { deps: entry.deps, cleanup: entry.effect() };
      }
    }
    return tree;
  }

  function unmount() {
    for (let index = 0; index < cursor; index++) {
      const effectState = hookValues[index + 1000];
      if (typeof effectState?.cleanup === 'function') effectState.cleanup();
    }
  }

  return {
    render,
    unmount,
    setChat,
    props,
    audioContexts,
    fetchCalls,
    playerState: () => injected.hooks.player.getSnapshot(),
  };
}

test('发送消息时立即停止正在播放的语音并释放音频资源', async () => {
  const harness = createHarness();
  harness.render('plain');
  harness.props.autoPlay('message-1');
  await tick();
  await tick();

  assert.equal(harness.playerState().active.phase, 'playing');
  assert.equal(harness.audioContexts.length, 1);
  const audio = harness.audioContexts[0];
  const source = audio.sources[0];
  assert.equal(source.started, true);
  assert.equal(source.stopped, false);

  harness.render('sending');

  assert.equal(harness.playerState().active, null);
  assert.equal(source.stopped, true);
  assert.equal(source.onended, null);
  assert.equal(audio.closed, true);
  assert.equal(harness.fetchCalls[0].signal.aborted, true);
  harness.unmount();
});

test('加载中的朗读在斜杠命令提交的各个阶段也会被取消', async () => {
  for (const phase of ['adjudicating', 'submitting']) {
    let rejectFetch;
    let signal;
    const pending = new Promise((_, reject) => {
      rejectFetch = reject;
    });
    const harness = createHarness({
      fetch: async (_url, init) => {
        signal = init.signal;
        init.signal.addEventListener('abort', () => {
          const error = new Error('aborted');
          error.name = 'AbortError';
          rejectFetch(error);
        });
        return pending;
      },
    });
    harness.render('plain');
    harness.props.autoPlay('message-1');
    assert.equal(harness.playerState().active.phase, 'loading');

    harness.render(phase);

    assert.equal(harness.playerState().active, null);
    assert.equal(harness.audioContexts[0].closed, true);
    assert.equal(signal.aborted, true);
    await tick();
    assert.equal(harness.playerState().notice, null);
    harness.unmount();
  }
});

test('普通输入和已认领但未发送的命令不会中断朗读', async () => {
  const harness = createHarness();
  harness.render('plain');
  harness.props.autoPlay('message-1');
  await tick();
  await tick();

  harness.render('plain');
  harness.render('claimed');

  assert.equal(harness.playerState().active.phase, 'playing');
  assert.equal(harness.audioContexts[0].sources[0].stopped, false);
  harness.unmount();
});

test('同一提交阶段内的重渲染不会误停新开始的朗读', async () => {
  const harness = createHarness();
  harness.render('sending');
  harness.props.autoPlay('message-1');
  await tick();
  await tick();
  assert.equal(harness.playerState().active.phase, 'playing');

  harness.render('sending');

  assert.equal(harness.playerState().active.phase, 'playing');
  assert.equal(harness.audioContexts[0].sources[0].stopped, false);

  harness.render('plain');
  harness.render('sending');
  assert.equal(harness.playerState().active, null);
  assert.equal(harness.audioContexts[0].sources[0].stopped, true);
  harness.unmount();
});

test('队列插话或恢复发送产生新的用户消息时停止朗读', async () => {
  for (const kind of ['user', 'steering']) {
    const harness = createHarness();
    harness.setChat({ messageId: 'user-1', kind, anchorSeq: 1 });
    harness.render('plain');
    harness.props.autoPlay('message-1');
    await tick();
    await tick();
    assert.equal(harness.playerState().active.phase, 'playing');

    harness.setChat({ messageId: 'user-2', kind, anchorSeq: 2 });
    harness.render('plain');

    assert.equal(harness.playerState().active, null);
    assert.equal(harness.audioContexts[0].sources[0].stopped, true);
    assert.equal(harness.audioContexts[0].closed, true);
    assert.equal(harness.fetchCalls[0].signal.aborted, true);
    harness.unmount();
  }
});

test('会话历史首次载入不会被误判为新发送', async () => {
  const harness = createHarness();
  harness.render('plain');
  harness.props.autoPlay('message-1');
  await tick();
  await tick();

  harness.setChat({ messageId: 'history-user', anchorSeq: 1 });
  harness.render('plain');

  assert.equal(harness.playerState().active.phase, 'playing');
  assert.equal(harness.audioContexts[0].sources[0].stopped, false);
  harness.unmount();
});

test('新用户消息与新回复同时到达时，不开始朗读该回复', async () => {
  const harness = createHarness();
  harness.setChat({ messageId: 'user-1', anchorSeq: 1, assistantId: 'assistant-1', assistantAnchorSeq: 2 });
  harness.render('plain');

  harness.setChat({ messageId: 'user-2', anchorSeq: 3, assistantId: 'assistant-2', assistantAnchorSeq: 4 });
  harness.render('plain');

  assert.equal(harness.playerState().active, null);
  assert.equal(harness.audioContexts.length, 1);
  assert.equal(harness.audioContexts[0].closed, true);
  assert.equal(harness.fetchCalls[0].signal.aborted, true);
  await tick();
  await tick();
  assert.equal(harness.playerState().active, null);
  assert.equal(harness.playerState().notice, null);
  harness.unmount();
});

test('初始窗口没有用户节点时，加载更早历史页不会误停朗读', async () => {
  const harness = createHarness();
  harness.setChat({ assistantId: 'assistant-1', assistantAnchorSeq: 20 });
  harness.render('plain');
  harness.props.autoPlay('message-1');
  await tick();
  await tick();
  assert.equal(harness.playerState().active.phase, 'playing');

  harness.setChat({ messageId: 'older-user', anchorSeq: 5, assistantId: 'assistant-1', assistantAnchorSeq: 20 });
  harness.render('plain');

  assert.equal(harness.playerState().active.phase, 'playing');
  assert.equal(harness.audioContexts[0].sources[0].stopped, false);
  harness.unmount();
});

test('窗口短暂清空后回填同一历史不会误停朗读', async () => {
  const harness = createHarness();
  harness.setChat({ messageId: 'user-1', anchorSeq: 2 });
  harness.render('plain');
  harness.props.autoPlay('message-1');
  await tick();
  await tick();
  assert.equal(harness.playerState().active.phase, 'playing');

  harness.setChat();
  harness.render('plain');
  harness.setChat({ messageId: 'user-1', anchorSeq: 2 });
  harness.render('plain');

  assert.equal(harness.playerState().active.phase, 'playing');
  assert.equal(harness.audioContexts[0].sources[0].stopped, false);
  harness.unmount();
});
