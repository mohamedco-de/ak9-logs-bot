'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { Protection } = require('../src/security/protection');
const { tmpStore, fakeGuild } = require('./helpers');

function setup() {
  const store = tmpStore();
  let clock = 0;
  const sent = [];
  const logger = { async emit(g, type, spec) { sent.push({ type, spec }); return { status: 'sent' }; } };
  const protection = new Protection({ store, logger, now: () => clock });
  return { store, protection, sent, advance: (sec) => { clock += sec * 1000; }, guild: fakeGuild('g1') };
}

test('3 باندات في 10 ثواني → تنبيه', async () => {
  const { protection, sent, guild } = setup();
  await protection.check(guild, 'ban', 'actor1');
  await protection.check(guild, 'ban', 'actor1');
  assert.strictEqual(sent.length, 0);
  const res = await protection.check(guild, 'ban', 'actor1');
  assert.strictEqual(res.status, 'alerted');
  assert.strictEqual(sent.length, 1);
  assert.strictEqual(sent[0].type, 'serverProtection');
});

test('الحركات المتباعدة ما تطلعش تنبيه', async () => {
  const { protection, sent, guild, advance } = setup();
  await protection.check(guild, 'ban', 'actor1');
  advance(30);
  await protection.check(guild, 'ban', 'actor1');
  advance(30);
  const res = await protection.check(guild, 'ban', 'actor1');
  assert.strictEqual(res.status, 'ok');
  assert.strictEqual(sent.length, 0);
});

test('الحماية المعطّلة ما ترصدش', async () => {
  const { store, protection, sent, guild } = setup();
  store.set('g1', 'protection.enabled', false);
  for (let i = 0; i < 5; i++) await protection.check(guild, 'ban', 'a');
  assert.strictEqual(sent.length, 0);
});
