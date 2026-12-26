import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LITE_TONE_STYLE,
  TONE_SPEED_FACTOR,
  TONE_STYLE,
  effectiveSpeed,
  normalizeToneStyle,
  splitSentences,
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

test('默认启用轻量少萝莉·俏皮语气', () => {
  assert.equal(TONE_STYLE, 'loli-playful');
  assert.equal(LITE_TONE_STYLE, 'loli-lite');
  assert.equal(normalizeToneStyle(undefined), 'loli-playful');
  assert.equal(normalizeToneStyle(null), 'loli-playful');
  assert.equal(normalizeToneStyle('loli-playful'), 'loli-playful');
  assert.equal(normalizeToneStyle('playful'), 'loli-playful');
  assert.equal(normalizeToneStyle('default'), 'loli-playful');
  assert.equal(normalizeToneStyle('loli-lite'), 'loli-lite');
  assert.equal(normalizeToneStyle('soft'), 'loli-lite');
});

test('toneStyle 可以关闭', () => {
  for (const value of ['off', 'none', 'raw', 'OFF', false]) {
    assert.equal(normalizeToneStyle(value), 'off');
  }
});

test('语速在基础值上乘 1.04 并限制在 0.5–2.0', () => {
  assert.equal(TONE_SPEED_FACTOR, 1.04);
  assert.equal(effectiveSpeed(1), 1.04);
  assert.equal(effectiveSpeed(1.5), 1.56);
  assert.equal(effectiveSpeed(1.98), 2);
  assert.equal(effectiveSpeed(0.1), 0.52);
  assert.equal(effectiveSpeed(Number.NaN), 1.04);
  assert.equal(effectiveSpeed(1, 'loli-lite'), 1.04);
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

test('默认风格只用官方标签，且不改写原始正文', () => {
  for (const raw of SAMPLES) {
    const styled = styleSpeechPart(raw);
    const tags = tagsOf(styled);
    assert.ok(tags.length >= 1, `${raw} 至少要有 [soft tone]`);
    assert.equal(tags[0], '[soft tone]', `${raw} 必须以 [soft tone] 开头`);
    assert.equal(tags[1], '[偷笑]', `${raw} 默认俏皮风格必须紧跟 [偷笑]`);
    for (const tag of tags) assert.ok(OFFICIAL_TAGS.has(tag), `出现非官方标签 ${tag}`);
    assert.equal(speakable(styled), speakable(raw), `${raw} 去掉标签后正文应保持不变`);
  }
});

test('每段开头之外最多两个情绪标签', () => {
  for (const raw of SAMPLES) {
    const styled = styleSpeechPart(raw);
    const first = splitSentences(raw)[0];
    const at = styled.indexOf(first);
    assert.ok(at >= 0, `${raw} 的首句应原样存在`);
    const tail = styled.slice(at + first.length);
    assert.ok(tagsOf(tail).length <= 2, `${raw} 内部标签过多: ${tagsOf(tail).join(' ')}`);
  }
});

test('toneStyle: off 时原样返回正文', () => {
  for (const raw of SAMPLES) {
    assert.equal(styleSpeechPart(raw, { toneStyle: 'off' }), raw);
  }
  assert.equal(styleSpeechPart('……', { toneStyle: 'off' }), '……');
});

test('纯标点没有可读内容时不加标签', () => {
  assert.equal(styleSpeechPart('……'), '……');
  assert.equal(styleSpeechPart('   '), '');
});

test('按内容选择语气标签', () => {
  const playful = styleSpeechPart('才不是摸鱼呢！本鱼只是在偷偷充电。嘿嘿，被你发现啦。');
  assert.equal(playful, '[soft tone] [偷笑] 才不是摸鱼呢！ 本鱼只是在偷偷充电。 [giggles] 嘿嘿，被你发现啦。');

  const affection = styleSpeechPart('晚安，亲亲。好梦呀！');
  assert.equal(affection, '[soft tone] [偷笑] [亲亲] 晚安，亲亲。 [轻笑] 好梦呀！');

  const question = styleSpeechPart('今天想听点什么？');
  assert.equal(question, '[soft tone] [偷笑] [嗯] 今天想听点什么？');

  const surprise = styleSpeechPart('哇塞，居然成功了？');
  assert.equal(surprise, '[soft tone] [偷笑] [gasps] 哇塞，居然成功了？');

  const greeting = styleSpeechPart('主人，搞定了。插件已经更新好了！');
  assert.equal(greeting, '[soft tone] [偷笑] 主人，搞定了。 [轻笑] 插件已经更新好了！');

  const shortNeutral = styleSpeechPart('把验证码贴给他。');
  assert.deepEqual(tagsOf(shortNeutral), ['[soft tone]', '[偷笑]']);

  const longNeutral = styleSpeechPart('窗外刚下过雨。空气里有一点点凉意，树叶上还挂着水珠，路边的灯也一盏一盏亮起来了，晚风轻轻吹过。');
  assert.deepEqual(tagsOf(longNeutral), ['[soft tone]', '[偷笑]', '[slow]']);
});

test('loli-lite 保留 1.1.0 的克制软甜语气', () => {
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
