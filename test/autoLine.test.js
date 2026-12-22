'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { AutoLine, shouldRespond } = require('../src/features/autoLine');
const { tmpStore, fakeChannel } = require('./helpers');

test('قواعد التشغيل: روم محدد، مش بوت، مش أمر', () => {
  const cfg = { enabled: true, channelIds: ['c1'] };
  assert.strictEqual(shouldRespond(cfg, { channelId: 'c1' }), true);
  assert.strictEqual(shouldRespond(cfg, { channelId: 'c2' }), false);
  assert.strictEqual(shouldRespond(cfg, { channelId: 'c1', authorBot: true }), false);
  assert.strictEqual(shouldRespond(cfg, { channelId: 'c1', isCommand: true }), false);
  assert.strictEqual(shouldRespond({ enabled: false, channelIds: ['c1'] }, { channelId: 'c1' }), false);
});

function makeMessage(channel) {
  const reactions = [];
  return {
    guild: { id: 'g1' },
    channelId: channel.id,
    channel,
    author: { bot: false },
    content: 'هاي',
    async react(emoji) {
      reactions.push(emoji);
      return true;
    },
    reactions
  };
}

test('يرسل الخط ويعمل رياكشن', async () => {
  const store = tmpStore();
  store.set('g1', 'autoLine', { enabled: true, channelIds: ['c1'], text: '━━━', reaction: '📌', keepOne: false });
  const channel = fakeChannel('c1');
  const line = new AutoLine({ store });
  const res = await line.handle(makeMessage(channel));
  assert.strictEqual(res.status, 'sent');
  assert.strictEqual(channel.sent.length, 1);
  assert.strictEqual(channel.sent[0].content, '━━━');
  assert.strictEqual(res.reacted, true);
});

test('keepOne يمسح الخط القديم', async () => {
  const store = tmpStore();
  store.set('g1', 'autoLine', { enabled: true, channelIds: ['c1'], text: '━━━', reaction: '', keepOne: true, lastMessageId: { c1: 'old' } });
  const channel = fakeChannel('c1');
  const line = new AutoLine({ store });
  const res = await line.handle(makeMessage(channel));
  assert.strictEqual(res.deleted, true);
  assert.strictEqual(res.reacted, false);
});

test('ما يرسلش في روم غير مستهدف', async () => {
  const store = tmpStore();
  store.set('g1', 'autoLine', { enabled: true, channelIds: ['c1'] });
  const channel = fakeChannel('c9');
  const line = new AutoLine({ store });
  const res = await line.handle(makeMessage(channel));
  assert.strictEqual(res.status, 'skipped');
  assert.strictEqual(channel.sent.length, 0);
});
