'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Store, defaultGuild, deepMerge } = require('../src/store');

function newStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ak9-store-'));
  return new Store({ file: path.join(dir, 'store.json'), writeDelayMs: 0 });
}

test('الإعدادات الافتراضية موجودة', () => {
  const g = defaultGuild();
  assert.strictEqual(g.joinFilter.minAccountAgeDays, 7);
  assert.strictEqual(g.joinFilter.requireAvatar, true);
  assert.strictEqual(g.staff.inactivityMinutes, 15);
  assert.strictEqual(g.autoLine.enabled, false);
  assert.strictEqual(g.protection.enabled, true);
});

test('كل سيرفر إعداداته لوحده', () => {
  const store = newStore();
  store.set('g1', 'joinFilter.minAccountAgeDays', 3);
  assert.strictEqual(store.get('g1', 'joinFilter.minAccountAgeDays'), 3);
  assert.strictEqual(store.get('g2', 'joinFilter.minAccountAgeDays'), 7);
});

test('الحفظ على القرص والقراءة من جديد', () => {
  const store = newStore();
  store.set('g1', 'logs.channels.memberJoin', 'c1');
  store.flush();
  const again = new Store({ file: store.file, writeDelayMs: 0 });
  assert.strictEqual(again.get('g1', 'logs.channels.memberJoin'), 'c1');
});

test('مسار متداخل جديد ينشأ تلقائياً', () => {
  const store = newStore();
  store.set('g1', 'a.b.c', 5);
  assert.strictEqual(store.get('g1', 'a.b.c'), 5);
});

test('ملف تالف ما يوقعش البوت', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ak9-bad-'));
  const file = path.join(dir, 'store.json');
  fs.writeFileSync(file, '{ this is not json');
  const store = new Store({ file, writeDelayMs: 0 });
  assert.deepStrictEqual(store.allGuildIds(), []);
});

test('deepMerge ما يضيعش القيم الافتراضية', () => {
  const merged = deepMerge({ a: 1, nested: { x: 1, y: 2 } }, { nested: { y: 5 } });
  assert.deepStrictEqual(merged, { a: 1, nested: { x: 1, y: 5 } });
});
