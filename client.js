window.__ModuleLoader__.load({
  id: '@local/dsh-dafeiyu-tts',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const NS = 'dafeiyu-tts';

    const zh = {
      'action.read': '用大肥鱼语音朗读',
      'action.stop': '停止大肥鱼朗读',
      'dock.loading': '大肥鱼正在准备语音…',
      'dock.playing': '大肥鱼正在朗读…',
      'dock.stop': '停止',
      'dock.dismiss': '关闭',
      'auto.label': '自动朗读',
      'auto.on': '开',
      'auto.off': '关',
      'auto.hint': '开启后，每条助手回复完成时会自动用大肥鱼语音朗读',
      'notice.no-text': '这条回复没有可朗读的文字',
      'notice.network': '语音服务连接失败，请检查网络后重试',
      'notice.timeout': '语音服务响应超时，请稍后重试',
      'notice.auth': '大肥鱼语音密钥无效或未配置，请检查设置文件或 DAFEIYU_TTS_API_KEY',
      'notice.quota': '大肥鱼语音本周额度不足，请到控制台查看套餐',
      'notice.busy': '大肥鱼语音服务正忙，请稍后再试',
      'notice.failed': '朗读失败，请稍后重试',
    };
    const en = {
      'action.read': 'Read aloud with Dafeiyu',
      'action.stop': 'Stop Dafeiyu reading',
      'dock.loading': 'Dafeiyu is preparing the voice…',
      'dock.playing': 'Dafeiyu is reading aloud…',
      'dock.stop': 'Stop',
      'dock.dismiss': 'Dismiss',
      'auto.label': 'Auto read',
      'auto.on': 'On',
      'auto.off': 'Off',
      'auto.hint': 'When on, each completed assistant reply is read aloud automatically in the Dafeiyu voice',
      'notice.no-text': 'This reply has no readable text',
      'notice.network': 'Could not reach the voice service. Check the network and try again',
      'notice.timeout': 'The voice service timed out. Try again in a moment',
      'notice.auth': 'The Dafeiyu voice API key is missing or invalid. Check the settings file or DAFEIYU_TTS_API_KEY',
      'notice.quota': 'The Dafeiyu voice weekly quota is used up. Check your plan in the console',
      'notice.busy': 'The Dafeiyu voice service is busy. Try again in a moment',
      'notice.failed': 'Reading aloud failed. Try again in a moment',
    };

    const CSS = [
      '.dft-action{display:inline-flex;align-items:center;justify-content:center;flex:none;width:calc(28px + var(--dsh-content-font-delta,0px));height:calc(28px + var(--dsh-content-font-delta,0px));padding:6px;border:none;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;}',
      '.dft-action svg{flex:none;width:calc(16px + var(--dsh-content-font-delta,0px));height:calc(16px + var(--dsh-content-font-delta,0px));}',
      '@media (hover:hover){.dft-action:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);}}',
      '.dft-action:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px;}',
      '.dft-action[data-dafeiyu-tts="playing"]{color:var(--dsw-alias-brand-primary);}',
      '.dft-bars{display:inline-flex;align-items:center;justify-content:center;gap:2px;width:16px;height:16px;}',
      '.dft-bars i{display:block;border-radius:1px;background:currentColor;}',
      '.dft-bars-loading i{width:2px;height:5px;opacity:.35;animation:dft-pulse 1s ease-in-out infinite;}',
      '.dft-bars-loading i:nth-child(2){animation-delay:.15s;}',
      '.dft-bars-loading i:nth-child(3){animation-delay:.3s;}',
      '.dft-bars-loading i:nth-child(4){animation-delay:.45s;}',
      '.dft-bars-playing{gap:1.5px;}',
      '.dft-bars-playing i{width:1.5px;height:5px;animation:dft-wave .9s ease-in-out infinite;}',
      '.dft-bars-playing i:nth-child(1),.dft-bars-playing i:nth-child(5){height:5px;}',
      '.dft-bars-playing i:nth-child(2),.dft-bars-playing i:nth-child(4){height:9px;}',
      '.dft-bars-playing i:nth-child(3){height:14px;}',
      '.dft-bars-playing i:nth-child(2){animation-delay:-.72s;}',
      '.dft-bars-playing i:nth-child(3){animation-delay:-.54s;}',
      '.dft-bars-playing i:nth-child(4){animation-delay:-.36s;}',
      '.dft-bars-playing i:nth-child(5){animation-delay:-.18s;}',
      '@keyframes dft-pulse{0%,60%,100%{opacity:.3;}30%{opacity:1;}}',
      '@keyframes dft-wave{0%,100%{transform:scaleY(1);}50%{transform:scaleY(.4);}}',
      '@media (prefers-reduced-motion:reduce){.dft-bars i{animation:none !important;}.dft-bars-loading i{opacity:.6;}}',
      '.dft-dock-wrap{display:inline-flex;align-items:center;justify-content:center;gap:6px;flex-wrap:wrap;}',
      '.dft-dock{display:flex;align-items:center;justify-content:center;gap:8px;padding:4px 10px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);}',
      '.dft-dock-empty{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0;}',
      '.dft-dock-error{color:var(--dsw-alias-state-error-primary);}',
      '.dft-dock-btn{display:inline-flex;align-items:center;justify-content:center;min-height:24px;flex:none;border:0;border-radius:5px;padding:0 8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font:inherit;cursor:pointer;}',
      '.dft-dock-btn:hover{color:var(--dsw-alias-label-primary);}',
      '.dft-dock-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px;}',
      '.dft-auto{display:inline-flex;align-items:center;gap:5px;min-height:24px;padding:0 8px;border:0;border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;font-family:inherit;cursor:pointer;}',
      '@media (hover:hover){.dft-auto:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);}}',
      '.dft-auto:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px;}',
      '.dft-auto-dot{display:block;width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-idle-primary);flex:none;}',
      '.dft-auto[aria-checked="true"] .dft-auto-dot{background:var(--dsw-alias-state-success-primary);}',
    ].join('\n');

    const AUTO_READ_KEY = 'dafeiyu-tts:auto-read';
    const PREFETCH_AHEAD = 2;
    const PLAYBACK_TARGET_PEAK = 0.8;
    const PLAYBACK_MAX_GAIN = 16;

    /** 未落定的提交阶段；claimed 只是已认领的命令草稿，尚未发送。 */
    function isSubmitInFlight(phase) {
      return phase === 'adjudicating' || phase === 'submitting' || phase === 'sending';
    }

    function loadAutoRead() {
      try {
        const saved = localStorage.getItem(AUTO_READ_KEY);
        return saved === null ? true : saved === '1';
      } catch {
        return true;
      }
    }

    function createObservable(initial) {
      let snapshot = initial;
      const listeners = new Set();
      return {
        getSnapshot: () => snapshot,
        subscribe: (listener) => {
          listeners.add(listener);
          return () => { listeners.delete(listener); };
        },
        set: (next) => {
          snapshot = next;
          for (const listener of [...listeners]) {
            try { listener(); } catch { /* one listener must not break the others */ }
          }
        },
      };
    }

    /** One reading at a time, played through the Web Audio API so the click's user gesture unlocks output. */
    class Player {
      constructor() {
        this.autoRead = loadAutoRead();
        this.lastAutoMessageId = undefined;
        this.state = createObservable({ active: null, notice: null, autoRead: this.autoRead });
        this.run = undefined;
        this.notices = 0;
      }

      publish(patch) {
        this.state.set({ ...this.state.getSnapshot(), ...patch });
      }

      setActive(phase) {
        const run = this.run;
        this.publish({
          active: run === undefined ? null : { sessionId: run.sessionId, messageId: run.messageId, phase },
        });
      }

      toggle(sessionId, messageId) {
        const run = this.run;
        if (run !== undefined && run.sessionId === sessionId && run.messageId === messageId) {
          this.stop();
          return;
        }
        this.stop();
        this.start(sessionId, messageId);
      }

      autoPlay(sessionId, messageId) {
        if (!this.autoRead) return;
        if (this.lastAutoMessageId === messageId) return;
        this.lastAutoMessageId = messageId;
        const run = this.run;
        if (run !== undefined && run.sessionId === sessionId && run.messageId === messageId) return;
        this.stop();
        this.start(sessionId, messageId, true);
      }

      toggleAutoRead() {
        this.setAutoRead(!this.autoRead);
      }

      setAutoRead(next) {
        this.autoRead = next;
        try {
          localStorage.setItem(AUTO_READ_KEY, next ? '1' : '0');
        } catch { /* storage may be unavailable */ }
        this.publish({ autoRead: next });
        if (!next && this.run !== undefined && this.run.auto === true) this.stop();
      }

      start(sessionId, messageId, auto = false) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx === undefined) {
          this.notify(sessionId, 'failed');
          return;
        }
        let ac;
        try {
          ac = new AudioCtx();
          if (ac.state === 'suspended') ac.resume().catch(() => {});
        } catch {
          this.notify(sessionId, 'failed');
          return;
        }
        const run = {
          sessionId, messageId, auto, abort: new AbortController(), ac,
          total: 0, index: 0, buffers: new Map(), pending: new Map(), source: null,
        };
        this.run = run;
        this.publish({ active: { sessionId, messageId, phase: 'loading' }, notice: null });
        this.load(run, 0).then(({ buffer, total }) => {
          if (run !== this.run) return;
          if (total > 0) run.total = total;
          this.play(run, buffer, 0);
        }).catch((error) => { this.fail(run, error); });
      }

      load(run, index) {
        if (run.buffers.has(index)) return Promise.resolve(run.buffers.get(index));
        if (run.pending.has(index)) return run.pending.get(index);
        const task = (async () => {
          const params = new URLSearchParams({
            sessionId: run.sessionId,
            messageId: run.messageId,
            part: String(index),
          });
          const response = await fetch('/dafeiyu-tts/audio?' + params.toString(), {
            method: 'GET',
            credentials: 'same-origin',
            headers: { 'Accept': 'audio/mpeg' },
            signal: run.abort.signal,
          });
          if (!response.ok) {
            const error = new Error('HTTP ' + response.status);
            error.kind = response.status === 422 ? 'no-text'
              : response.status === 504 ? 'timeout'
                : response.status === 401 ? 'auth'
                  : response.status === 402 ? 'quota'
                    : response.status === 503 ? 'busy'
                      : 'failed';
            throw error;
          }
          const total = Number(response.headers.get('X-Dafeiyu-Parts') || '0');
          const data = await response.arrayBuffer();
          if (data.byteLength < 512) {
            const error = new Error('empty audio');
            error.kind = 'failed';
            throw error;
          }
          const buffer = await run.ac.decodeAudioData(data);
          const value = { buffer, total };
          run.buffers.set(index, value);
          return value;
        })();
        run.pending.set(index, task);
        task.then(() => run.pending.delete(index), () => run.pending.delete(index));
        return task;
      }

      play(run, buffer, index) {
        if (run !== this.run) return;
        const source = run.ac.createBufferSource();
        source.buffer = buffer;
        if (typeof run.ac.createGain === 'function') {
          const gain = run.ac.createGain();
          gain.gain.value = this.playbackGain(buffer);
          source.connect(gain);
          gain.connect(run.ac.destination);
        } else {
          source.connect(run.ac.destination);
        }
        run.index = index;
        run.source = source;
        source.onended = () => {
          if (run !== this.run || run.source !== source) return;
          run.source = null;
          this.advance(run);
        };
        try {
          if (run.ac.state === 'suspended') run.ac.resume().catch(() => {});
          source.start(0);
        } catch (error) {
          this.fail(run, error);
          return;
        }
        this.setActive('playing');
        this.prefetch(run, index + 1);
      }

      /** 大肥鱼 TTS 原始输出偏轻；按每段解码后的峰值提升音量，并给峰值留出余量避免削波。 */
      playbackGain(buffer) {
        if (buffer === null || typeof buffer !== 'object'
          || typeof buffer.numberOfChannels !== 'number' || typeof buffer.getChannelData !== 'function') return 1;
        let peak = 0;
        for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
          const samples = buffer.getChannelData(channel);
          for (let index = 0; index < samples.length; index++) {
            const value = Math.abs(samples[index]);
            if (value > peak) peak = value;
          }
        }
        if (!(peak > 0) || !Number.isFinite(peak)) return 1;
        return Math.min(PLAYBACK_MAX_GAIN, PLAYBACK_TARGET_PEAK / peak);
      }

      prefetch(run, from) {
        const end = Math.min(run.total, from + PREFETCH_AHEAD);
        for (let index = from; index < end; index++) {
          if (run.buffers.has(index) || run.pending.has(index)) continue;
          this.load(run, index).catch(() => {});
        }
      }

      advance(run) {
        const next = run.index + 1;
        if (next >= run.total) {
          this.stop();
          return;
        }
        this.setActive('loading');
        this.load(run, next).then(({ buffer, total }) => {
          if (run !== this.run) return;
          if (total > 0) run.total = total;
          this.play(run, buffer, next);
        }).catch((error) => { this.fail(run, error); });
      }

      stop() {
        const run = this.run;
        if (run === undefined) return;
        this.release(run);
        this.run = undefined;
        this.publish({ active: null });
      }

      release(run) {
        run.abort.abort();
        if (run.source !== null) {
          run.source.onended = null;
          try { run.source.stop(); } catch { /* already stopped */ }
          run.source = null;
        }
        run.buffers.clear();
        run.pending.clear();
        try {
          const closing = run.ac.close();
          if (closing !== undefined && typeof closing.catch === 'function') closing.catch(() => {});
        } catch { /* already closed */ }
      }

      fail(run, error) {
        if (run !== this.run) return;
        let kind = 'failed';
        if (error !== null && typeof error === 'object') {
          if (typeof error.kind === 'string') kind = error.kind;
          else if (error.name === 'TimeoutError') kind = 'timeout';
          else if (error instanceof TypeError) kind = 'network';
        }
        this.release(run);
        this.run = undefined;
        this.publish({ active: null });
        if (!(run.auto === true && kind === 'no-text')) this.notify(run.sessionId, kind);
      }

      notify(sessionId, kind) {
        const notice = { sessionId, seq: ++this.notices, kind };
        this.publish({ notice });
      }

      dismissNotice() {
        if (this.state.getSnapshot().notice !== null) this.publish({ notice: null });
      }

      leave(sessionId) {
        if (this.run !== undefined && this.run.sessionId === sessionId) this.stop();
        const notice = this.state.getSnapshot().notice;
        if (notice !== null && notice.sessionId === sessionId) this.dismissNotice();
      }

      dispose() {
        this.stop();
        this.dismissNotice();
      }
    }

    function SpeakerGlyph() {
      return h('svg', {
        viewBox: '0 0 24 24', width: 16, height: 16, fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
      },
        h('path', { d: 'M4 9.5v5h3.6L13 18.5v-13L7.6 9.5H4z' }),
        h('path', { d: 'M16.2 9.2a4 4 0 0 1 0 5.6' }),
        h('path', { d: 'M18.8 6.8a7.5 7.5 0 0 1 0 10.4' }),
      );
    }

    function Bars({ phase }) {
      const count = phase === 'playing' ? 5 : 4;
      const bars = [];
      for (let index = 0; index < count; index++) bars.push(h('i', { key: index }));
      return h('span', { className: 'dft-bars dft-bars-' + phase, 'aria-hidden': 'true' }, bars);
    }

    function SpeakAction({ sessionId, messageId, usePlayer, toggle, t }) {
      const phase = usePlayer(state => {
        const active = state.active;
        return active !== null && active.sessionId === sessionId && active.messageId === messageId ? active.phase : undefined;
      });
      const label = phase === undefined ? t('action.read') : t('action.stop');
      const onClick = React.useCallback(() => { toggle(messageId); }, [toggle, messageId]);
      return h('button', {
        type: 'button',
        className: 'dft-action',
        'aria-label': label,
        title: label,
        'data-dafeiyu-tts': phase === undefined ? 'idle' : phase,
        'data-action-ongoing': phase === undefined ? undefined : '',
        onClick,
      }, phase === undefined ? h(SpeakerGlyph) : h(Bars, { phase }));
    }

    function latestAssistantMessageId(snapshot) {
      if (snapshot === undefined || snapshot === null) return null;
      const order = snapshot.order;
      for (let index = order.length - 1; index >= 0; index--) {
        const node = snapshot.nodes.get(order[index]);
        if (node !== undefined && node.kind === 'turn-tail') {
          const id = node.data?.closing?.finalNode?.messageId;
          if (typeof id === 'string' && id !== '') return id;
        }
      }
      return null;
    }

    /** 最新一条已进入对话的用户消息（含队列插话）。 */
    function latestSubmittedNode(snapshot) {
      if (snapshot === undefined || snapshot === null) return null;
      const order = snapshot.order;
      for (let index = order.length - 1; index >= 0; index--) {
        const node = snapshot.nodes.get(order[index]);
        if (node !== undefined && (node.kind === 'user' || node.kind === 'steering')) {
          return node;
        }
      }
      return null;
    }

    function submittedMessageId(snapshot) {
      const id = latestSubmittedNode(snapshot)?.data?.messageId;
      return typeof id === 'string' && id !== '' ? id : null;
    }

    function submittedMessageAnchor(snapshot) {
      const anchor = latestSubmittedNode(snapshot)?.anchorSeq;
      return typeof anchor === 'number' && Number.isFinite(anchor) ? anchor : null;
    }

    /** 当前已载入对话窗口的最末锚点；翻页只会带来更小的序号。 */
    function chatTailAnchor(snapshot) {
      if (snapshot === undefined || snapshot === null) return null;
      let tail = null;
      for (const key of snapshot.order) {
        const anchor = snapshot.nodes.get(key)?.anchorSeq;
        if (typeof anchor === 'number' && Number.isFinite(anchor) && (tail === null || anchor > tail)) tail = anchor;
      }
      return tail;
    }

    function PlayerDock({ sessionId, usePlayer, useChat, useSession, useInput, stop, dismissNotice, leave, autoPlay, toggleAutoRead, t }) {
      const active = usePlayer(state => state.active !== null && state.active.sessionId === sessionId ? state.active : null);
      const notice = usePlayer(state => state.notice !== null && state.notice.sessionId === sessionId ? state.notice : null);
      const autoRead = usePlayer(state => state.autoRead);
      const openState = useSession(snapshot => snapshot.openState);
      const latestMessageId = useChat(latestAssistantMessageId);
      const chatTailSeq = useChat(chatTailAnchor);
      const lastSubmittedMessageId = useChat(submittedMessageId);
      const lastSubmittedAnchor = useChat(submittedMessageAnchor);
      const submitInFlight = useInput(state => isSubmitInFlight(state.phase));
      const autoReadRef = React.useRef({ sessionId: undefined, armed: false, last: null });
      const submittedRef = React.useRef({ sessionId: undefined, highWater: null, last: null });
      const leaveRef = React.useRef(leave);
      leaveRef.current = leave;
      const stopRef = React.useRef(stop);
      stopRef.current = stop;
      React.useEffect(() => () => leaveRef.current(), []);
      React.useEffect(() => {
        if (submitInFlight) stopRef.current();
      }, [submitInFlight]);
      React.useEffect(() => {
        const state = autoReadRef.current;
        if (state.sessionId !== sessionId) {
          state.sessionId = sessionId;
          state.armed = openState === 'open';
          state.last = latestMessageId;
          return;
        }
        if (openState !== 'open') {
          state.armed = false;
          state.last = latestMessageId;
          return;
        }
        if (!state.armed) {
          state.armed = true;
          state.last = latestMessageId;
          return;
        }
        if (state.last === latestMessageId) return;
        state.last = latestMessageId;
        if (latestMessageId !== null && autoRead) autoPlay(latestMessageId);
      }, [sessionId, openState, latestMessageId, autoRead, autoPlay]);
      React.useEffect(() => {
        const state = submittedRef.current;
        const seenThrough = chatTailSeq === null
          ? lastSubmittedAnchor
          : lastSubmittedAnchor === null ? chatTailSeq : Math.max(chatTailSeq, lastSubmittedAnchor);
        if (state.sessionId !== sessionId) {
          state.sessionId = sessionId;
          state.highWater = seenThrough;
          state.last = lastSubmittedMessageId;
          return;
        }
        if (state.highWater === null) {
          state.highWater = seenThrough;
          state.last = lastSubmittedMessageId;
          return;
        }
        const previousHighWater = state.highWater;
        if (seenThrough !== null && seenThrough > previousHighWater) state.highWater = seenThrough;
        if (state.last === lastSubmittedMessageId) return;
        state.last = lastSubmittedMessageId;
        if (lastSubmittedMessageId !== null && lastSubmittedAnchor !== null
          && lastSubmittedAnchor > previousHighWater) stopRef.current();
      }, [sessionId, chatTailSeq, lastSubmittedMessageId, lastSubmittedAnchor]);
      const text = active !== null
        ? (active.phase === 'loading' ? t('dock.loading') : t('dock.playing'))
        : notice !== null ? t('notice.' + notice.kind) : '';
      const button = active !== null
        ? h('button', { type: 'button', className: 'dft-dock-btn', onClick: stop, 'aria-label': t('dock.stop') }, t('dock.stop'))
        : notice !== null
          ? h('button', { type: 'button', className: 'dft-dock-btn', onClick: dismissNotice, 'aria-label': t('dock.dismiss') }, t('dock.dismiss'))
          : null;
      const className = active === null && notice === null
        ? 'dft-dock dft-dock-empty'
        : notice !== null ? 'dft-dock dft-dock-error' : 'dft-dock';
      return h('div', { className: 'dft-dock-wrap' },
        h('button', {
          type: 'button',
          role: 'switch',
          'aria-checked': autoRead,
          'aria-label': t('auto.label'),
          title: t('auto.hint'),
          className: 'dft-auto',
          onClick: toggleAutoRead,
        },
          h('span', { className: 'dft-auto-dot', 'aria-hidden': 'true' }),
          t('auto.label') + ' · ' + (autoRead ? t('auto.on') : t('auto.off')),
        ),
        h('div', { className, role: 'status', 'aria-live': 'polite' },
          text === '' ? null : h('span', null, text),
          button,
        ),
      );
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => {
          const style = document.createElement('style');
          style.setAttribute('data-dafeiyu-tts', 'style');
          style.textContent = CSS;
          document.head.appendChild(style);
          return () => { style.remove(); };
        }, 'dafeiyu-tts: styles');
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dafeiyu-tts: locale');
        const player = new Player();
        ctx.effect(() => () => { player.dispose(); }, 'dafeiyu-tts: player');

        ctx.slots.inject('conversation.chat.assistant-actions', () => ctx.slots.register({
          name: 'conversation.chat.assistant-actions',
          id: 'dafeiyu-tts',
          order: 21,
          locale: NS,
          inject: (sessionId) => ({
            hooks: { player: player.state },
            toggle: (messageId) => { player.toggle(sessionId, messageId); },
          }),
        }, SpeakAction));

        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'dafeiyu-tts-status',
          order: 100,
          locale: NS,
          inject: (sessionId) => ({
            hooks: { player: player.state },
            stop: () => {
              if (player.run !== undefined && player.run.sessionId === sessionId) player.stop();
            },
            dismissNotice: () => { player.dismissNotice(); },
            leave: () => { player.leave(sessionId); },
            autoPlay: (messageId) => { player.autoPlay(sessionId, messageId); },
            toggleAutoRead: () => { player.toggleAutoRead(); },
          }),
        }, PlayerDock));
      },
    };
  },
});
