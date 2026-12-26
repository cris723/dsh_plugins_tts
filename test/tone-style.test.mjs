import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TONE_STYLE,
  LITE_TONE_STYLE,
  TONE_SPEED_FACTOR,
  TONE_STYLE,
  effectiveSpeed,
  normalizeToneStyle,
  splitSentences,
  splitParts,
  styleSpeechPart,
} from '../index.js';

// 只使用官方文档列出的语气标签，避免把不支持的方括号标签发给云端。
const OFFICIAL_TAGS = new Set([
  '[soft tone]', '[轻笑]', '[偷笑]', '[giggles]', '[亲亲]', '[gasps]', '[嗯]', '[slow]',
]);
const tagsOf = (text) => [...text.matchAll(/\[[^\]]+\]/g)].map((match) => match[0]);
const speakable = (text) => text.replace(/\[[^\]]+\]/g, '').replace(/\s+/g, '');

const SAMPLES = [
  '把验证码贴给他。',
  '窗外刚下过雨。空气里有一点点凉意，树叶上还挂着水珠，路边的灯也一盏一盏亮起来了，晚风轻轻吹过。',
  '主人，搞定了。插件已经更新好了！',
  '你好呀！今天想听点什么？',
  '才不是摸鱼呢！本鱼只是在偷偷充电。嘿嘿。',
  '晚安，亲亲。好梦呀！',
  '哇塞，居然成功了？',
  '……嗯。',
];

test('默认关闭自动语气标签，只有显式配置才启用风格', () => {
  assert.equal(DEFAULT_TONE_STYLE, 'off');
  assert.equal(TONE_STYLE, 'loli-playful');
  assert.equal(LITE_TONE_STYLE, 'loli-lite');
  for (const value of [undefined, null, '', 'off', 'none', 'raw', 'default', 'unknown', false]) {
    assert.equal(normalizeToneStyle(value), 'off', `value=${String(value)}`);
  }
  assert.equal(normalizeToneStyle('loli-playful'), 'loli-playful');
  assert.equal(normalizeToneStyle('playful'), 'loli-playful');
  assert.equal(normalizeToneStyle('loli-lite'), 'loli-lite');
  assert.equal(normalizeToneStyle('soft'), 'loli-lite');
});

test('默认不调整语速，启用风格后才 ×1.04 并限制在 0.5–2.0', () => {
  assert.equal(TONE_SPEED_FACTOR, 1.04);
  assert.equal(effectiveSpeed(1), 1);
  assert.equal(effectiveSpeed(1.5), 1.5);
  assert.equal(effectiveSpeed(0.1), 0.5);
  assert.equal(effectiveSpeed(1.98), 1.98);
  assert.equal(effectiveSpeed(2.5), 2);
  assert.equal(effectiveSpeed(Number.NaN), 1);
  assert.equal(effectiveSpeed(1, 'loli-playful'), 1.04);
  assert.equal(effectiveSpeed(1, 'loli-lite'), 1.04);
  assert.equal(effectiveSpeed(1.98, 'loli-playful'), 2);
  assert.equal(effectiveSpeed(0.5, 'loli-playful'), 0.52);
  assert.equal(effectiveSpeed(1, 'off'), 1);
  assert.equal(effectiveSpeed(2, 'off'), 2);
});

test('按句末标点和换行拆句并保留标点', () => {
  assert.deepEqual(splitSentences('主人，搞定了。插件已经更新好了！'), ['主人，搞定了。', '插件已经更新好了！']);
  assert.deepEqual(splitSentences('你好呀！今天想听点什么？'), ['你好呀！', '今天想听点什么？']);
  assert.deepEqual(splitSentences('他说：“好呀！”然后笑了。'), ['他说：“好呀！”', '然后笑了。']);
  assert.deepEqual(splitSentences('……嗯。'), ['……嗯。']);
  assert.deepEqual(splitSentences('第一行\n第二行'), ['第一行', '第二行']);
  assert.deepEqual(splitSentences(''), []);
});

test('默认和 toneStyle: off 都原样返回正文，不加任何标签', () => {
  for (const raw of SAMPLES) {
    assert.equal(styleSpeechPart(raw), raw);
    assert.equal(styleSpeechPart(raw, { toneStyle: 'off' }), raw);
    assert.ok(tagsOf(styleSpeechPart(raw, { toneStyle: 'loli-playful' })).length >= 2, `${raw} 显式开启后应有语气标签`);
  }
  assert.equal(styleSpeechPart('……'), '……');
  assert.equal(styleSpeechPart('   '), '');
});

test('开启 loli-playful 后只用官方标签，且不改写原始正文', () => {
  for (const raw of SAMPLES) {
    const styled = styleSpeechPart(raw, { toneStyle: 'loli-playful' });
    const tags = tagsOf(styled);
    assert.ok(tags.length >= 2, `${raw} 至少要有 [soft tone] 和 [偷笑]`);
    assert.equal(tags[0], '[soft tone]', `${raw} 必须以 [soft tone] 开头`);
    assert.equal(tags[1], '[偷笑]', `${raw} 的俏皮风格必须紧跟 [偷笑]`);
    for (const tag of tags) assert.ok(OFFICIAL_TAGS.has(tag), `出现非官方标签 ${tag}`);
    assert.equal(speakable(styled), speakable(raw), `${raw} 去掉标签后正文应保持不变`);
  }
});

test('开启风格后每段开头之外最多两个情绪标签', () => {
  for (const raw of SAMPLES) {
    const styled = styleSpeechPart(raw, { toneStyle: 'loli-playful' });
    const first = splitSentences(raw)[0];
    const at = styled.indexOf(first);
    assert.ok(at >= 0, `${raw} 的首句应原样存在`);
    const tail = styled.slice(at + first.length);
    assert.ok(tagsOf(tail).length <= 2, `${raw} 内部标签过多: ${tagsOf(tail).join(' ')}`);
  }
});

test('纯标点没有可读内容时不加标签', () => {
  assert.equal(styleSpeechPart('……', { toneStyle: 'loli-playful' }), '……');
  assert.equal(styleSpeechPart('   ', { toneStyle: 'loli-playful' }), '');
});

test('按内容选择语气标签（显式开启 loli-playful）', () => {
  const playful = styleSpeechPart('才不是摸鱼呢！本鱼只是在偷偷充电。嘿嘿，被你发现啦。', { toneStyle: 'loli-playful' });
  assert.equal(playful, '[soft tone] [偷笑] 才不是摸鱼呢！ 本鱼只是在偷偷充电。 [giggles] 嘿嘿，被你发现啦。');

  const affection = styleSpeechPart('晚安，亲亲。好梦呀！', { toneStyle: 'loli-playful' });
  assert.equal(affection, '[soft tone] [偷笑] [亲亲] 晚安，亲亲。 [轻笑] 好梦呀！');

  const question = styleSpeechPart('今天想听点什么？', { toneStyle: 'loli-playful' });
  assert.equal(question, '[soft tone] [偷笑] [嗯] 今天想听点什么？');

  const surprise = styleSpeechPart('哇塞，居然成功了？', { toneStyle: 'loli-playful' });
  assert.equal(surprise, '[soft tone] [偷笑] [gasps] 哇塞，居然成功了？');

  const greeting = styleSpeechPart('主人，搞定了。插件已经更新好了！', { toneStyle: 'loli-playful' });
  assert.equal(greeting, '[soft tone] [偷笑] 主人，搞定了。 [轻笑] 插件已经更新好了！');

  const shortNeutral = styleSpeechPart('把验证码贴给他。', { toneStyle: 'loli-playful' });
  assert.deepEqual(tagsOf(shortNeutral), ['[soft tone]', '[偷笑]']);

  const longNeutral = styleSpeechPart('窗外刚下过雨。空气里有一点点凉意，树叶上还挂着水珠，路边的灯也一盏一盏亮起来了，晚风轻轻吹过。', { toneStyle: 'loli-playful' });
  assert.deepEqual(tagsOf(longNeutral), ['[soft tone]', '[偷笑]', '[slow]']);
});

test('loli-lite 保留较克制的软甜语气', () => {
  assert.equal(styleSpeechPart('把验证码贴给他。', { toneStyle: 'loli-lite' }), '[soft tone] 把验证码贴给他。');
  assert.equal(styleSpeechPart('今天想听点什么？', { toneStyle: 'loli-lite' }), '[soft tone] [嗯] 今天想听点什么？');
  assert.equal(
    styleSpeechPart('才不是摸鱼呢！本鱼只是在偷偷充电。嘿嘿。', { toneStyle: 'loli-lite' }),
    '[soft tone] [偷笑] 才不是摸鱼呢！ 本鱼只是在偷偷充电。 [giggles] 嘿嘿。',
  );
  assert.equal(
    styleSpeechPart('晚安，亲亲。好梦呀！', { toneStyle: 'loli-lite' }),
    '[soft tone] [亲亲] 晚安，亲亲。 [轻笑] 好梦呀！',
  );
  assert.equal(
    styleSpeechPart('主人，搞定了。插件已经更新好了！', { toneStyle: 'loli-lite' }),
    '[soft tone] [轻笑] 主人，搞定了。 [giggles] 插件已经更新好了！',
  );
});

test('长回复按 160 字上限切段且 100 字不再被拆开', () => {
  assert.equal(splitParts('好。'.repeat(50)).length, 1);
  const text = '好的。'.repeat(200);
  const parts = splitParts(text);
  assert.ok(parts.length >= 2);
  assert.ok(parts.every(part => part.length <= 160));
  assert.equal(parts.join(''), text);
});
