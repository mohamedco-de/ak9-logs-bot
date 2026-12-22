'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { VoiceStats } = require('../src/staff/voiceStats');
const { tmpStore } = require('./helpers');

function setup() {
  const store = tmpStore();
  let clock = 0;
  const stats = new VoiceStats({ store, now: () => clock });
  return { store, stats, advance: (sec) => { clock += sec * 1000; } };
}

test('احتساب ساعات الصوت عند الخروج', () => {
  const { stats, advance } = setup();
  stats.start('g1', 'u1', 'vc1', 'صوت عام');
  advance(3600);
  stats.stop('g1', 'u1');
  assert.strictEqual(stats.total('g1', 'u1'), 3600);
});

test('النقل بين قنوات ما يضيعش الوقت', () => {
  const { stats, advance } = setup();
  stats.start('g1', 'u1', 'vc1');
  advance(1800);
  stats.start('g1', 'u1', 'vc2');
  advance(600);
  stats.stop('g1', 'u1');
  assert.strictEqual(stats.total('g1', 'u1'), 2400);
});

test('الوقت الحالي داخل الصوت يتحسب لحظياً', () => {
  const { stats, advance } = setup();
  stats.start('g1', 'u1', 'vc1');
  advance(120);
  assert.strictEqual(stats.total('g1', 'u1'), 120);
  assert.strictEqual(stats.isInVoice('g1', 'u1'), true);
});

test('ترتيب آخر 10 حسب الساعات + فلترة رتبة', () => {
  const { stats, advance } = setup();
  for (let i = 0; i < 12; i++) {
    stats.start('g1', `u${i}`, 'vc1');
    advance(60 * (12 - i));
    stats.stop('g1', `u${i}`);
  }
  const top = stats.top('g1', { limit: 10 });
  assert.strictEqual(top.length, 10);
  assert.strictEqual(top[0].userId, 'u0');
  assert.ok(top[0].seconds > top[1].seconds);

  const filtered = stats.top('g1', { limit: 10, userIds: new Set(['u11', 'u10']) });
  assert.deepStrictEqual(filtered.map((r) => r.userId), ['u10', 'u11']);
});

test('التصفير للكل ولعضو واحد', () => {
  const { stats, advance } = setup();
  stats.start('g1', 'u1', 'vc1');
  advance(100);
  stats.stop('g1', 'u1');
  stats.start('g1', 'u2', 'vc1');
  advance(50);
  stats.stop('g1', 'u2');

  stats.reset('g1', 'u1');
  assert.strictEqual(stats.total('g1', 'u1'), 0);
  assert.strictEqual(stats.total('g1', 'u2'), 50);

  stats.reset('g1');
  assert.strictEqual(stats.total('g1', 'u2'), 0);
});

test('البيانات لكل سيرفر لوحده', () => {
  const { stats, advance } = setup();
  stats.start('g1', 'u1', 'vc1');
  advance(100);
  stats.stop('g1', 'u1');
  assert.strictEqual(stats.total('g1', 'u1'), 100);
  assert.strictEqual(stats.total('g2', 'u1'), 0);
});

test('الجلسة تبقى محفوظة بعد إعادة التشغيل', () => {
  const { store, stats, advance } = setup();
  stats.start('g1', 'u1', 'vc1');
  advance(300);
  const again = new VoiceStats({ store, now: () => 300 * 1000 });
  assert.strictEqual(again.isInVoice('g1', 'u1'), true);
  assert.strictEqual(again.total('g1', 'u1'), 300);
});
