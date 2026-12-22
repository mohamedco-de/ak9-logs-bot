'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { EntryRouting, pairsFor, formatMessage, DEFAULT_TEMPLATE } = require('../src/features/entryRouting');
const { allCommands } = require('../src/commands');
const { tmpStore, fakeGuild, fakeUser } = require('./helpers');

const entryCmd = allCommands().find((c) => c.name === 'دخول');

function makeCtx(store, options) {
  const replies = [];
  const roles = new Map([
    ['r1', { id: 'r1', name: 'الإدارة' }],
    ['r2', { id: 'r2', name: 'مشرف' }]
  ]);
  const channels = new Map([
    ['c1', { id: 'c1', name: 'الإدارة' }],
    ['c2', { id: 'c2', name: 'المشرفين' }]
  ]);
  const guild = fakeGuild('g1');
  guild.roles = { cache: { get: (id) => roles.get(id) || null }, everyone: { id: 'g1-everyone' } };
  guild.channels = { cache: { get: (id) => channels.get(id) || null, find: () => null } };
  const ctx = {
    guild,
    member: { id: 'admin1', permissions: { has: () => true } },
    channel: { id: 'c-cmd', async send() {} },
    prefix: '!',
    options,
    store,
    async reply(p) {
      replies.push(p);
      return p;
    }
  };
  return { ctx, replies };
}

test('صياغة الرسالة: منشن حقيقي واسم الرتبة', () => {
  const text = formatMessage(DEFAULT_TEMPLATE, { memberId: '123', roleName: 'الإدارة' });
  assert.ok(text.includes('<@123>'));
  assert.ok(text.includes('تم تسجيل دخول الإداري'));
  const custom = formatMessage('يا {العضو} خد {الرتبة} في {السيرفر}', { memberId: '9', roleName: 'مشرف', username: 'ali', guildName: 'AK9' });
  assert.strictEqual(custom, 'يا ali خد مشرف في AK9');
});

test('مطابقة الرتب: أكتر من رتبة، والموقوفة بتتخطى', () => {
  const cfg = { roles: { r1: { channelId: 'c1' }, r2: { channelId: 'c2', enabled: false } } };
  const pairs = pairsFor(cfg, ['r1', 'r2', 'r3']);
  assert.strictEqual(pairs.length, 1);
  assert.strictEqual(pairs[0].channelId, 'c1');
});

function makeMember(roleIds) {
  const sent = [];
  const channel = (id) => ({
    id,
    async send(payload) {
      sent.push({ id, payload });
      return { id: `m-${sent.length}` };
    }
  });
  const channels = new Map([['c1', channel('c1')], ['c2', channel('c2')]]);
  const member = {
    id: 'u1',
    user: fakeUser('u1'),
    guild: {
      id: 'g1',
      name: 'AK9',
      roles: { cache: { get: (id) => ({ id, name: id === 'r1' ? 'الإدارة' : 'مشرف' }) } },
      channels: { cache: { get: (id) => channels.get(id) || null } }
    },
    roles: { cache: new Map(roleIds.map((id) => [id, { id }])) }
  };
  return { member, sent };
}

test('عضو داخل بالرتبة → رسالة ترحيب بمنشن في الروم المحدد', async () => {
  const store = tmpStore();
  store.set('g1', 'entry', { roles: { r1: { channelId: 'c1' } } });
  const routing = new EntryRouting({ store });
  const { member, sent } = makeMember(['r1']);
  const res = await routing.handle(member);
  assert.strictEqual(res.status, 'sent');
  assert.strictEqual(sent.length, 1);
  assert.strictEqual(sent[0].id, 'c1');
  assert.ok(sent[0].payload.content.includes('<@u1>'));
  assert.deepStrictEqual(sent[0].payload.allowedMentions.users, ['u1']);
});

test('عضو من غير الرتبة، أو بوت، ما يتبعتش له حاجة', async () => {
  const store = tmpStore();
  store.set('g1', 'entry', { roles: { r1: { channelId: 'c1' } } });
  const routing = new EntryRouting({ store });

  const none = makeMember(['r9']);
  assert.strictEqual((await routing.handle(none.member)).status, 'skipped');
  assert.strictEqual(none.sent.length, 0);

  const bot = makeMember(['r1']);
  bot.member.user = { id: 'u1', bot: true, username: 'b' };
  assert.strictEqual((await routing.handle(bot.member)).status, 'skipped');
  assert.strictEqual(bot.sent.length, 0);
});

test('الأمر: إضافة رتبة وروم، رتبة تانية، إيقاف، وقائمة', async () => {
  const store = tmpStore();

  await entryCmd.run(makeCtx(store, { رتبة: { id: 'r1', name: 'الإدارة' }, روم: { id: 'c1', name: 'الإدارة' } }).ctx);
  assert.strictEqual(store.get('g1', 'entry.roles.r1.channelId'), 'c1');
  assert.strictEqual(store.get('g1', 'entry.roles.r1.enabled'), true);

  await entryCmd.run(makeCtx(store, { رتبة: { id: 'r2', name: 'مشرف' }, روم: { id: 'c2', name: 'المشرفين' }, رسالة: 'يا {منشن} روح {الرتبة}' }).ctx);
  assert.strictEqual(store.get('g1', 'entry.roles.r2.channelId'), 'c2');
  assert.ok(store.get('g1', 'entry.roles.r2.message').includes('{منشن}'));

  const list = makeCtx(store, {});
  await entryCmd.run(list.ctx);
  assert.strictEqual(list.replies.length, 1);

  await entryCmd.run(makeCtx(store, { رتبة: { id: 'r1', name: 'الإدارة' }, تفعيل: false }).ctx);
  assert.strictEqual(store.get('g1', 'entry.roles.r1.enabled'), false);
  assert.strictEqual(store.get('g1', 'entry.roles.r1.channelId'), 'c1');
});

test('روم من غير رتبة، أو إيقاف رتبة مش مظبوطة → خطأ', async () => {
  const store = tmpStore();
  const noRole = makeCtx(store, { روم: { id: 'c1', name: 'الإدارة' } });
  await entryCmd.run(noRole.ctx);
  assert.strictEqual(noRole.replies.length, 1);

  const off = makeCtx(store, { رتبة: { id: 'r9', name: 'جديد' }, تفعيل: false });
  await entryCmd.run(off.ctx);
  assert.strictEqual(off.replies.length, 1);
  assert.strictEqual(store.get('g1', 'entry.roles.r9', null), null);
});

test('التوجيه بيفضل شغال بعد إعادة التشغيل', async () => {
  const store = tmpStore();
  store.set('g1', 'entry', { roles: { r1: { channelId: 'c1', enabled: true } } });
  store.flush();
  const { Store } = require('../src/store');
  const reopened = new Store({ file: store.file, writeDelayMs: 0 });
  const routing = new EntryRouting({ store: reopened });
  const { member, sent } = makeMember(['r1']);
  assert.strictEqual((await routing.handle(member)).status, 'sent');
  assert.strictEqual(sent.length, 1);
});
