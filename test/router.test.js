'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { Router, parseBool } = require('../src/router');
const { allCommands } = require('../src/commands');
const { tmpStore, fakeGuild, fakeChannel } = require('./helpers');

function makeRouter(store, overrides = {}) {
  const router = new Router({
    client: {},
    store,
    commands: allCommands(),
    defaultPrefix: '!',
    deps: { voice: { reset: () => {}, top: () => [] }, staff: { openSessions: () => [], checkOut: async () => ({ action: 'none' }) } }
  });
  return router;
}

function makeMessage(guild, content, { canManage = true } = {}) {
  const channel = fakeChannel('c1');
  const message = {
    guild,
    channel,
    content,
    author: { bot: false, id: 'u1' },
    member: { id: 'u1', permissions: { has: () => canManage } },
    async reply(payload) {
      channel.sent.push(payload);
      return payload;
    }
  };
  return { message, channel };
}

test('parseBool يفهم العربي والإنجليزي', () => {
  assert.strictEqual(parseBool('نعم'), true);
  assert.strictEqual(parseBool('تعطيل'), false);
  assert.strictEqual(parseBool('on'), true);
  assert.strictEqual(parseBool('xyz'), undefined);
});

test('أمر بالبادئة ينفّذ ويحفظ', async () => {
  const store = tmpStore();
  const router = makeRouter(store);
  const guild = fakeGuild('g1');
  const { message } = makeMessage(guild, '!فلتر تفعيل نعم اقل_عمر 4');
  const res = await router.handleMessage(message);
  assert.strictEqual(res.status, 'ok');
  assert.strictEqual(store.get('g1', 'joinFilter.enabled'), true);
  assert.strictEqual(store.get('g1', 'joinFilter.minAccountAgeDays'), 4);
});

test('الاختصار الإنجليزي يشتغل', async () => {
  const store = tmpStore();
  const router = makeRouter(store);
  const guild = fakeGuild('g1');
  const { message } = makeMessage(guild, '!prefix .');
  const res = await router.handleMessage(message);
  assert.strictEqual(res.status, 'ok');
  assert.strictEqual(store.get('g1', 'prefix'), '.');
});

test('بدون صلاحية إدارة السيرفر → ممنوع', async () => {
  const store = tmpStore();
  const router = makeRouter(store);
  const guild = fakeGuild('g1');
  const { message, channel } = makeMessage(guild, '!فلتر تفعيل نعم', { canManage: false });
  const res = await router.handleMessage(message);
  assert.strictEqual(res.status, 'forbidden');
  assert.strictEqual(store.get('g1', 'joinFilter.enabled'), false);
  assert.match(JSON.stringify(channel.sent[0].embeds[0]), /إدارة السيرفر/);
});

test('أمر غير معروف ما ينفّذش', async () => {
  const store = tmpStore();
  const router = makeRouter(store);
  const { message } = makeMessage(fakeGuild('g1'), '!كلام فاضي');
  const res = await router.handleMessage(message);
  assert.strictEqual(res.status, 'unknown-command');
});

test('رسالة عادية مش أمر تتجاهل', async () => {
  const store = tmpStore();
  const router = makeRouter(store);
  const { message } = makeMessage(fakeGuild('g1'), 'السلام عليكم');
  const res = await router.handleMessage(message);
  assert.strictEqual(res.status, 'ignored');
});

test('آخر خيار نصي ياخذ باقي الكلام', async () => {
  const store = tmpStore();
  const router = makeRouter(store);
  const guild = fakeGuild('g1');
  const channel = guild._addChannel(fakeChannel('c-chat', 'شات'));
  const { message } = makeMessage(guild, `!خط ${channel.id} النص كلام كثير هنا`);
  const opts = await router.parsePrefixOptions(allCommands().find((c) => c.name === 'خط'), [channel.id, 'النص', 'كلام', 'كثير', 'هنا'], message);
  assert.strictEqual(opts['النص'], 'كلام كثير هنا');
});

test('بادئة مخصصة لكل سيرفر', () => {
  const store = tmpStore();
  const router = makeRouter(store);
  assert.strictEqual(router.prefixFor('g1'), '!');
  store.set('g1', 'prefix', '.');
  assert.strictEqual(router.prefixFor('g1'), '.');
  assert.strictEqual(router.prefixFor('g2'), '!');
});

test('أوامر السلاش تأكد التفاعل فورًا وترد بـ editReply (مش reply)', async () => {
  const { Router } = require('../src/router');
  const { allCommands } = require('../src/commands');
  const calls = [];
  const interaction = {
    isChatInputCommand: () => true,
    guild: fakeGuild('g1'),
    memberPermissions: { has: () => true },
    commandName: 'اعدادات',
    deferred: false,
    replied: false,
    options: {
      getMember: () => null,
      getUser: () => null,
      getChannel: () => null,
      getRole: () => null,
      getInteger: () => null,
      getBoolean: () => null,
      getString: () => null
    },
    async deferReply(opts) {
      this.deferred = true;
      calls.push(['defer', opts]);
    },
    async editReply(opts) {
      this.replied = true;
      calls.push(['edit', opts]);
    },
    async reply(opts) {
      calls.push(['reply', opts]);
    },
    async followUp(opts) {
      calls.push(['follow', opts]);
    }
  };
  const store = tmpStore();
  const router = new Router({ client: {}, store, commands: allCommands(), deps: {} });
  const res = await router.handleInteraction(interaction);
  assert.strictEqual(res.status, 'ok');
  assert.strictEqual(calls[0][0], 'defer', 'لازم defer قبل التنفيذ');
  assert.ok(calls.some((c) => c[0] === 'edit'), 'الرد النهائي عبر editReply');
  assert.ok(!calls.some((c) => c[0] === 'reply'), 'مش بنستخدم reply بعد defer');
});

test('الكونتكست بيوصل للوحدة الصوتية (كان سبب إن /صوت ما دخلش الروم)', async () => {
  const { Router } = require('../src/router');
  const seen = {};
  const fakeCmd = {
    name: 'فحص',
    description: 'فحص تمرير الوحدات',
    options: [],
    async run(ctx) {
      seen.voice247 = ctx.voice247;
      seen.autoReaction = ctx.autoReaction;
      seen.entryRouting = ctx.entryRouting;
    }
  };
  const store = tmpStore();
  const voice247 = { marker: 'voice' };
  const router = new Router({ client: {}, store, commands: [fakeCmd], deps: { voice247, autoReaction: { a: 1 }, entryRouting: { e: 1 } } });
  const interaction = {
    isChatInputCommand: () => true,
    guild: fakeGuild('g1'),
    memberPermissions: { has: () => true },
    commandName: 'فحص',
    deferred: false,
    replied: false,
    options: { getMember: () => null, getUser: () => null, getChannel: () => null, getRole: () => null, getInteger: () => null, getBoolean: () => null, getString: () => null },
    async deferReply() { this.deferred = true; },
    async editReply() { this.replied = true; },
    async reply() {},
    async followUp() {}
  };
  await router.handleInteraction(interaction);
  assert.strictEqual(seen.voice247, voice247);
  assert.ok(seen.autoReaction && seen.entryRouting);
});
