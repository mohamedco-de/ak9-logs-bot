'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { AutoReaction, shouldReact, normalizeEmoji, emojiNameOnly } = require('../src/features/autoReaction');
const { allCommands } = require('../src/commands');
const { tmpStore, fakeGuild, fakeChannel } = require('./helpers');

const reactCmd = allCommands().find((c) => c.name === 'رياكشن');

function makeCtx(store, options) {
  const replies = [];
  const channels = new Map([
    ['c1', { id: 'c1', name: 'عام' }],
    ['c2', { id: 'c2', name: 'ثاني' }]
  ]);
  const guild = fakeGuild('g1');
  guild.channels = { cache: { get: (cid) => channels.get(cid) || null, find: () => null } };
  const emojis = [{ id: '900000000000000001', name: 'capy', toString: () => '<:capy:900000000000000001>' }];
  guild.emojis = { cache: { find: (fn) => emojis.find(fn) || null } };
  const ctx = {
    guild,
    member: { id: 'admin1', permissions: { has: () => true } },
    channel: fakeChannel('c-cmd'),
    prefix: '!',
    options,
    store,
    async reply(payload) {
      replies.push(payload);
      return payload;
    }
  };
  return { ctx, replies };
}

test('تطبيع الإيموجي: عادي، مخصص، متحرك، وبالاسم', () => {
  assert.deepStrictEqual(normalizeEmoji('🔥'), { key: '🔥', react: '🔥', custom: false });
  const custom = normalizeEmoji('<:capy:900000000000000001>');
  assert.strictEqual(custom.custom, true);
  assert.strictEqual(custom.react, '<:capy:900000000000000001>');
  const animated = normalizeEmoji('<a:spin:900000000000000002>');
  assert.strictEqual(animated.react, '<a:spin:900000000000000002>');
  assert.strictEqual(animated.key, 'a:spin:900000000000000002');
  assert.strictEqual(emojiNameOnly(':capy:'), 'capy');
  assert.strictEqual(emojiNameOnly('🔥'), null);
  assert.strictEqual(normalizeEmoji('   '), null);
});

test('قواعد الرياكشن: روم مظبوط، إيقاف، رسايل البوت، رسايل البوت نفسه', () => {
  const cfg = { ignoreBots: true, channels: { c1: { emoji: '🔥', react: '🔥', enabled: true } } };
  assert.ok(shouldReact(cfg, { channelId: 'c1', authorId: 'u1' }));
  assert.strictEqual(shouldReact(cfg, { channelId: 'c2', authorId: 'u1' }), null);
  assert.strictEqual(shouldReact(cfg, { channelId: 'c1', authorId: 'bot1', authorBot: true }), null);
  assert.ok(shouldReact({ ...cfg, ignoreBots: false }, { channelId: 'c1', authorId: 'bot1', authorBot: true }));
  assert.strictEqual(shouldReact(cfg, { channelId: 'c1', authorId: 'self', selfId: 'self' }), null);
  assert.strictEqual(shouldReact({ channels: { c1: { emoji: '🔥', enabled: false } } }, { channelId: 'c1', authorId: 'u1' }), null);
});

function makeMessage(channelId) {
  const reactions = [];
  return {
    guild: { id: 'g1' },
    channelId,
    client: { user: { id: 'self' } },
    author: { id: 'u1', bot: false },
    async react(emoji) {
      reactions.push(emoji);
      return true;
    },
    reactions
  };
}

test('البوت يحط الرياكشن على الرسالة الجديدة فقط في الروم المظبوط', async () => {
  const store = tmpStore();
  store.set('g1', 'autoReaction', { ignoreBots: true, channels: { c1: { emoji: '🔥', react: '🔥', enabled: true } } });
  const ar = new AutoReaction({ store });
  const hit = makeMessage('c1');
  assert.strictEqual((await ar.handle(hit)).status, 'reacted');
  assert.deepStrictEqual(hit.reactions, ['🔥']);
  const miss = makeMessage('c2');
  assert.strictEqual((await ar.handle(miss)).status, 'skipped');
  assert.deepStrictEqual(miss.reactions, []);
});

test('الأمر يضيف روم، يعرض القائمة، ويوقف الروم', async () => {
  const store = tmpStore();

  const add = makeCtx(store, { روم: { id: 'c1', name: 'عام' }, ايموجي: '🔥' });
  await reactCmd.run(add.ctx);
  assert.deepStrictEqual(store.get('g1', 'autoReaction.channels.c1.emoji'), '🔥');
  assert.strictEqual(store.get('g1', 'autoReaction.channels.c1.enabled'), true);

  const add2 = makeCtx(store, { روم: { id: 'c2', name: 'ثاني' }, ايموجي: '<:capy:900000000000000001>' });
  await reactCmd.run(add2.ctx);
  assert.strictEqual(store.get('g1', 'autoReaction.channels.c2.emoji'), 'capy:900000000000000001');

  const list = makeCtx(store, {});
  await reactCmd.run(list.ctx);
  assert.strictEqual(list.replies.length, 1);

  const off = makeCtx(store, { روم: { id: 'c1', name: 'عام' }, تفعيل: false });
  await reactCmd.run(off.ctx);
  assert.strictEqual(store.get('g1', 'autoReaction.channels.c1.enabled'), false);
  assert.strictEqual(store.get('g1', 'autoReaction.channels.c1.emoji'), '🔥');

  const on = makeCtx(store, { روم: { id: 'c1', name: 'عام' }, تفعيل: true });
  await reactCmd.run(on.ctx);
  assert.strictEqual(store.get('g1', 'autoReaction.channels.c1.enabled'), true);
});

test('الاسم :capy: يتحول لإيموجي السيرفر، والاسم الغلط يطلع خطأ', async () => {
  const store = tmpStore();
  const good = makeCtx(store, { روم: { id: 'c1', name: 'عام' }, ايموجي: ':capy:' });
  await reactCmd.run(good.ctx);
  assert.strictEqual(store.get('g1', 'autoReaction.channels.c1.emoji'), 'capy:900000000000000001');

  const bad = makeCtx(store, { روم: { id: 'c1', name: 'عام' }, ايموجي: ':nope:' });
  await reactCmd.run(bad.ctx);
  assert.strictEqual(bad.replies.length, 1);
});

test('إيقاف روم مش مظبوط يطلع خطأ بدل ما يحفظ', async () => {
  const store = tmpStore();
  const res = makeCtx(store, { روم: { id: 'cX', name: 'جديد' }, تفعيل: false });
  await reactCmd.run(res.ctx);
  assert.strictEqual(res.replies.length, 1);
  assert.strictEqual(store.get('g1', 'autoReaction.channels.cX', null), null);
});

test('الإعداد بيفضل بعد إعادة التشغيل (مخزن جديد على نفس الملف)', async () => {
  const store = tmpStore();
  store.set('g1', 'autoReaction', { ignoreBots: true, channels: { c1: { emoji: '🔥', react: '🔥', enabled: true } } });
  store.flush();
  const { Store } = require('../src/store');
  const reopened = new Store({ file: store.file, writeDelayMs: 0 });
  const ar = new AutoReaction({ store: reopened });
  const msg = makeMessage('c1');
  assert.strictEqual((await ar.handle(msg)).status, 'reacted');
});
