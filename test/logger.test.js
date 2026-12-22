'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { Logger } = require('../src/logs/logger');
const { tmpStore, fakeGuild, fakeChannel } = require('./helpers');

test('ما يرسلش لو ما فيه روم محدد', async () => {
  const store = tmpStore();
  const logger = new Logger({ store });
  const guild = fakeGuild();
  const res = await logger.emit(guild, 'memberJoin', { title: 'x' });
  assert.strictEqual(res.status, 'skipped');
  assert.strictEqual(res.reason, 'no-channel');
});

test('يرسل على الروم المحدد بإيمبد وتذييل', async () => {
  const store = tmpStore();
  store.set('g1', 'logs.channels', { memberJoin: 'c1' });
  const logger = new Logger({ store, now: () => 1700000000000 });
  const guild = fakeGuild('g1');
  const channel = guild._addChannel(fakeChannel('c1'));
  const res = await logger.emit(guild, 'memberJoin', { title: 'انضمام', description: 'عضو' });
  assert.strictEqual(res.status, 'sent');
  assert.strictEqual(channel.sent.length, 1);
  const raw = channel.sent[0].embeds[0];
  const embed = raw && typeof raw.toJSON === 'function' ? raw.toJSON() : raw;
  assert.strictEqual(embed.title, 'انضمام');
  assert.match(embed.footer.text, /انضمام عضو/);
  assert.deepStrictEqual(channel.sent[0].allowedMentions, { parse: [] });
});

test('النوع المعطّل ما يرسلش', async () => {
  const store = tmpStore();
  store.set('g1', 'logs.channels', { memberJoin: 'c1' });
  store.set('g1', 'logs.enabled', { memberJoin: false });
  const logger = new Logger({ store });
  const guild = fakeGuild('g1');
  const channel = guild._addChannel(fakeChannel('c1'));
  const res = await logger.emit(guild, 'memberJoin', { title: 'x' });
  assert.strictEqual(res.status, 'skipped');
  assert.strictEqual(res.reason, 'disabled');
  assert.strictEqual(channel.sent.length, 0);
});

test('نوع غير معروف يرجع خطأ', async () => {
  const store = tmpStore();
  const logger = new Logger({ store });
  const res = await logger.emit(fakeGuild(), 'nope', {});
  assert.strictEqual(res.status, 'error');
});
