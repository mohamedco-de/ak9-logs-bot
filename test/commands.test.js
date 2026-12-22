'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { allCommands } = require('../src/commands');
const { buildAll } = require('../src/commands/registry');
const { tmpStore, fakeGuild, fakeUser, fakeMember, fakeChannel } = require('./helpers');

const commands = allCommands();
const byName = (name) => commands.find((c) => c.name === name);

function makeCtx(store, { options = {}, guild = fakeGuild('g1'), voice = null, staff = null } = {}) {
  const replies = [];
  const ctx = {
    client: {},
    guild,
    member: { id: 'admin1', permissions: { has: () => true } },
    channel: fakeChannel('c-cmd'),
    prefix: '!',
    options,
    isSlash: false,
    store,
    voice,
    staff,
    logger: null,
    async reply(payload) {
      replies.push(payload);
      return payload;
    }
  };
  return { ctx, replies };
}

test('كل الأوامر مسجلة بأسماء فريدة وشرح موجود', () => {
  const names = commands.map((c) => c.name);
  assert.strictEqual(new Set(names).size, names.length);
  for (const c of commands) assert.ok(c.description && c.description.length > 3, c.name);
});

test('إعدادات السلاش صالحة (discord.js يبنيها بدون أخطاء)', () => {
  const body = buildAll(commands);
  assert.strictEqual(body.length, commands.length);
  for (const cmd of body) {
    assert.ok(cmd.name);
    assert.ok(cmd.description);
    for (const opt of cmd.options || []) {
      assert.match(opt.name, /^[-_\p{L}\p{N}]{1,32}$/u, `اسم خيار غير صالح: ${opt.name}`);
      assert.ok(opt.description.length <= 100);
    }
  }
});

test('/لوق يربط نوع بروم', async () => {
  const store = tmpStore();
  const { ctx, replies } = makeCtx(store, { options: { النوع: 'memberJoin', الروم: { id: 'c-log' } } });
  await byName('لوق').run(ctx);
  assert.strictEqual(store.get('g1', 'logs.channels.memberJoin'), 'c-log');
  assert.strictEqual(replies.length, 1);
});

test('/لوق بنوع غلط يطلع خطأ', async () => {
  const store = tmpStore();
  const { ctx, replies } = makeCtx(store, { options: { النوع: 'nope' } });
  await byName('لوق').run(ctx);
  assert.ok(replies[0].embeds[0]);
  assert.ok(!store.get('g1', 'logs.channels.memberJoin'));
});

test('/فلتر يحفظ كل القيم', async () => {
  const store = tmpStore();
  const { ctx } = makeCtx(store, {
    options: { تفعيل: true, اقل_عمر: 5, صورة_شخصية: false, الإجراء: 'kick', رتبة_تجاوز: { id: 'role1' }, مستثنى: { id: 'user1' } }
  });
  await byName('فلتر').run(ctx);
  assert.strictEqual(store.get('g1', 'joinFilter.enabled'), true);
  assert.strictEqual(store.get('g1', 'joinFilter.minAccountAgeDays'), 5);
  assert.strictEqual(store.get('g1', 'joinFilter.requireAvatar'), false);
  assert.strictEqual(store.get('g1', 'joinFilter.action'), 'kick');
  assert.deepStrictEqual(store.get('g1', 'joinFilter.bypassRoleIds'), ['role1']);
  assert.deepStrictEqual(store.get('g1', 'joinFilter.whitelistUserIds'), ['user1']);
});

test('/متابعة يحفظ الرتب والرومات ووقت الخمول', async () => {
  const store = tmpStore();
  const { ctx } = makeCtx(store, { options: { رتبة: { id: 'staff' }, روم: { id: 'c1' }, وقت_الخمول: 20 } });
  await byName('متابعة').run(ctx);
  assert.deepStrictEqual(store.get('g1', 'staff.roleIds'), ['staff']);
  assert.deepStrictEqual(store.get('g1', 'staff.channelIds'), ['c1']);
  assert.strictEqual(store.get('g1', 'staff.inactivityMinutes'), 20);
});

test('/خط يفعّل الروم ويحفظ النص والرياكشن', async () => {
  const store = tmpStore();
  const { ctx } = makeCtx(store, { options: { روم: { id: 'c-chat' }, النص: '━━━━', رياكشن: '📌' } });
  await byName('خط').run(ctx);
  assert.strictEqual(store.get('g1', 'autoLine.enabled'), true);
  assert.deepStrictEqual(store.get('g1', 'autoLine.channelIds'), ['c-chat']);
  assert.strictEqual(store.get('g1', 'autoLine.text'), '━━━━');
  assert.strictEqual(store.get('g1', 'autoLine.reaction'), '📌');
});

test('/حماية يحفظ الحدود', async () => {
  const store = tmpStore();
  const { ctx } = makeCtx(store, { options: { تفعيل: true, باند: 5, حذف_رومات: 1 } });
  await byName('حماية').run(ctx);
  assert.strictEqual(store.get('g1', 'protection.thresholds.ban'), 5);
  assert.strictEqual(store.get('g1', 'protection.thresholds.channelDelete'), 1);
});

test('/توظيف و/رتب_ادارية يحفظون الرتب', async () => {
  const store = tmpStore();
  await byName('توظيف').run(makeCtx(store, { options: { رتبة: { id: 'hire' } } }).ctx);
  await byName('رتب_ادارية').run(makeCtx(store, { options: { رتبة: { id: 'adm' } } }).ctx);
  assert.deepStrictEqual(store.get('g1', 'hiring.roleIds'), ['hire']);
  assert.deepStrictEqual(store.get('g1', 'adminRoles'), ['adm']);
});

test('/تصفير يصفّر ساعات عضو أو الكل', async () => {
  const store = tmpStore();
  const resets = [];
  const voice = { reset: (g, id) => resets.push(id) };
  await byName('تصفير').run(makeCtx(store, { options: { عضو: { id: 'u1' } }, voice }).ctx);
  await byName('تصفير').run(makeCtx(store, { options: {}, voice }).ctx);
  assert.deepStrictEqual(resets, ['u1', null]);
});

test('/اداريين يطلع آخر 10 حسب الصوت للإداريين فقط', async () => {
  const store = tmpStore();
  store.set('g1', 'staff.roleIds', ['staff']);
  const guild = fakeGuild('g1');
  const staffMember = fakeMember(guild, fakeUser('u1', { username: 'إداري' }), ['staff']);
  const normalMember = fakeMember(guild, fakeUser('u2'), []);
  guild.members.cache.set('u1', staffMember);
  guild.members.cache.set('u2', normalMember);

  const seen = [];
  const voice = {
    top: (g, opts) => {
      seen.push(opts);
      return [{ userId: 'u1', seconds: 7200, inVoice: false, name: 'إداري' }];
    }
  };
  const { ctx, replies } = makeCtx(store, { options: { العدد: 10 }, guild, voice });
  await byName('اداريين').run(ctx);
  assert.ok(seen[0].userIds.has('u1'));
  assert.ok(!seen[0].userIds.has('u2'));
  assert.strictEqual(replies.length, 1);
});

test('/اعدادات يعرض ملخص', async () => {
  const store = tmpStore();
  store.set('g1', 'logs.channels', { memberJoin: 'c1', memberLeave: 'c2' });
  const { ctx, replies } = makeCtx(store, {});
  await byName('اعدادات').run(ctx);
  const embed = replies[0].embeds[0];
  const json = typeof embed.toJSON === 'function' ? embed.toJSON() : embed;
  assert.match(json.fields[0].value, /2 \/ 35/);
});

test('/مساعدة يعرض كل الأوامر', async () => {
  const store = tmpStore();
  const { ctx, replies } = makeCtx(store, {});
  await byName('مساعدة').run(ctx);
  const embed = replies[0].embeds[0];
  const json = typeof embed.toJSON === 'function' ? embed.toJSON() : embed;
  assert.ok(json.fields.length >= commands.length - 1);
});

test('/لوقات بدون إنشاء يحسب المربوط فقط', async () => {
  const store = tmpStore();
  store.set('g1', 'logs.channels', { memberJoin: 'c1' });
  const guild = fakeGuild('g1');
  guild.channels.cache.get = (id) => (id === 'c1' ? { id: 'c1', name: 'x' } : null);
  const { ctx, replies } = makeCtx(store, { options: { انشاء: false }, guild });
  await byName('لوقات').run(ctx);
  const json = replies[0].embeds[0].toJSON ? replies[0].embeds[0].toJSON() : replies[0].embeds[0];
  assert.match(json.description, /1/);
});

test('/بادئة تغيّر البادئة', async () => {
  const store = tmpStore();
  await byName('بادئة').run(makeCtx(store, { options: { البادئة: '.' } }).ctx);
  assert.strictEqual(store.get('g1', 'prefix'), '.');
});
