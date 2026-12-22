'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { Voice247 } = require('../src/features/voice247');
const { allCommands } = require('../src/commands');
const { tmpStore, fakeGuild } = require('./helpers');

const voiceCmd = allCommands().find((c) => c.name === 'صوت');

function fakeManager(store, { fail = null } = {}) {
  const calls = [];
  let current = null;
  return {
    calls,
    async join(guild, channelId) {
      calls.push(['join', guild.id, channelId]);
      if (fail) throw new Error(fail);
      current = channelId;
      return {};
    },
    async leave(guildId) {
      calls.push(['leave', guildId]);
      current = null;
    },
    currentChannel() {
      return current;
    },
    status() {
      return current ? 'ready' : 'لا يوجد اتصال';
    }
  };
}

function makeCtx(store, options, manager) {
  const replies = [];
  const guild = fakeGuild('g1');
  guild.channels = { cache: { get: () => null, find: () => null } };
  const ctx = {
    guild,
    member: { id: 'admin1', permissions: { has: () => true } },
    channel: { id: 'c-cmd', async send() {} },
    prefix: '!',
    options,
    store,
    voice247: manager,
    async reply(p) {
      replies.push(p);
      return p;
    }
  };
  return { ctx, replies };
}

test('الروم المحفوظ: بيتحسب بس لو مفعّل وفيه روم', () => {
  const store = tmpStore();
  const v = new Voice247({ store, client: null, logger: { log() {}, error() {} } });
  assert.strictEqual(v.homeChannel('g1'), null);
  store.set('g1', 'voice247', { channelId: 'v1', enabled: true });
  assert.strictEqual(v.homeChannel('g1'), 'v1');
  store.set('g1', 'voice247', { channelId: 'v1', enabled: false });
  assert.strictEqual(v.homeChannel('g1'), null);
});

test('onSelfUpdate: لو البوت في الروم الصح مفيش رجوع، ولو طلع يجدول رجوع', async () => {
  const store = tmpStore();
  store.set('g1', 'voice247', { channelId: 'v1', enabled: true });
  const v = new Voice247({ store, client: null, logger: { log() {}, error() {} } });
  let scheduled = 0;
  v.scheduleRejoin = () => {
    scheduled += 1;
    return null;
  };
  await v.onSelfUpdate({ guild: { id: 'g1' }, channelId: 'v1' });
  assert.strictEqual(scheduled, 0);
  await v.onSelfUpdate({ guild: { id: 'g1' }, channelId: null });
  assert.strictEqual(scheduled, 1);
});

test('الأمر: تحديد روم صوتي يدخل البوت فيه ويحفظ الإعداد', async () => {
  const store = tmpStore();
  const manager = fakeManager(store);
  const { ctx, replies } = makeCtx(store, { روم: { id: 'v1', name: 'صوتي', type: 2 } }, manager);
  await voiceCmd.run(ctx);
  assert.deepStrictEqual(store.get('g1', 'voice247'), { channelId: 'v1', enabled: true });
  assert.deepStrictEqual(manager.calls[0], ['join', 'g1', 'v1']);
  assert.strictEqual(replies.length, 1);
});

test('الأمر: روم نصي يترفض', async () => {
  const store = tmpStore();
  const manager = fakeManager(store);
  const { ctx, replies } = makeCtx(store, { روم: { id: 't1', name: 'شات', type: 0 } }, manager);
  await voiceCmd.run(ctx);
  assert.strictEqual(manager.calls.length, 0);
  assert.strictEqual(replies.length, 1);
  assert.strictEqual(store.get('g1', 'voice247.channelId', null), null);
});

test('الأمر: إيقاف يطلع البوت ويحفظ الحالة، وتشغيل تاني يرجع', async () => {
  const store = tmpStore();
  store.set('g1', 'voice247', { channelId: 'v1', enabled: true });
  const manager = fakeManager(store);

  const off = makeCtx(store, { تفعيل: false }, manager);
  await voiceCmd.run(off.ctx);
  assert.strictEqual(store.get('g1', 'voice247.enabled'), false);
  assert.deepStrictEqual(manager.calls[0], ['leave', 'g1']);

  const on = makeCtx(store, { تفعيل: true }, manager);
  await voiceCmd.run(on.ctx);
  assert.strictEqual(store.get('g1', 'voice247.enabled'), true);
  assert.deepStrictEqual(manager.calls[1], ['join', 'g1', 'v1']);
});

test('الأمر: تشغيل من غير روم محفوظ يطلع خطأ', async () => {
  const store = tmpStore();
  const manager = fakeManager(store);
  const { ctx, replies } = makeCtx(store, { تفعيل: true }, manager);
  await voiceCmd.run(ctx);
  assert.strictEqual(replies.length, 1);
  assert.strictEqual(manager.calls.length, 0);
});

test('الإعداد بيفضل بعد إعادة التشغيل', () => {
  const store = tmpStore();
  store.set('g1', 'voice247', { channelId: 'v9', enabled: true });
  store.flush();
  const { Store } = require('../src/store');
  const reopened = new Store({ file: store.file, writeDelayMs: 0 });
  const v = new Voice247({ store: reopened, client: null, logger: { log() {}, error() {} } });
  assert.strictEqual(v.homeChannel('g1'), 'v9');
});

test('فشل الدخول: الرسالة بتقول السبب الحقيقي والاعداد بيتوقف بدل ما يدّعي النجاح', async () => {
  const store = tmpStore();
  const manager = fakeManager(store, { fail: 'البوت مش عنده صلاحية **Connect** في الروم ده.' });
  const { ctx, replies } = makeCtx(store, { روم: { id: 'v1', name: 'صوتي', type: 2 } }, manager);
  await voiceCmd.run(ctx);
  assert.strictEqual(replies.length, 1);
  const embed = replies[0].embeds[0].toJSON ? replies[0].embeds[0].toJSON() : replies[0].embeds[0];
  assert.ok(String(embed.description).includes('Connect'), 'الرسالة لازم تذكر السبب');
  assert.strictEqual(store.get('g1', 'voice247.enabled'), false);
  assert.ok(String(store.get('g1', 'voice247.lastError')).includes('Connect'));
});

test('لو الاتصال ما بقاش ready، ما نعلنش نجاح', async () => {
  const store = tmpStore();
  const stuck = {
    calls: [],
    async join(guild, channelId) {
      this.calls.push(['join', channelId]);
    },
    async leave() {},
    currentChannel: () => null,
    status: () => 'connecting'
  };
  const { ctx, replies } = makeCtx(store, { روم: { id: 'v1', name: 'صوتي', type: 2 } }, stuck);
  await voiceCmd.run(ctx);
  const embed = replies[0].embeds[0].toJSON ? replies[0].embeds[0].toJSON() : replies[0].embeds[0];
  assert.ok(String(embed.description).includes('مش دخل'));
  assert.strictEqual(store.get('g1', 'voice247.enabled'), false);
});
