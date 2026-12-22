'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { buildEmbed } = require('../src/core/embeds');
const { COLORS } = require('../src/core/colors');
const joinFilter = require('../src/security/joinFilter');
const staffEmbeds = require('../src/staff/embeds');
const roles = require('../src/logs/roles');
const { fakeGuild, fakeUser, fakeMember } = require('./helpers');

test('buildEmbed يبني إيمبد صالح بكل الحقول', () => {
  const embed = buildEmbed({
    color: COLORS.warn,
    author: { name: 'fwert.4', iconURL: 'https://cdn.example/a.png' },
    title: '🚩 انطبق فلتر الانضمام',
    description: 'وصف',
    fields: [
      { name: 'العضو', value: '<@1>' },
      { name: 'فاضي', value: '' },
      { name: 'الإجراء', value: 'log' }
    ],
    thumbnail: 'https://cdn.example/t.png',
    footerText: '<t:1:f> | التحقق'
  });
  const json = embed.toJSON();
  assert.strictEqual(json.color, COLORS.warn);
  assert.strictEqual(json.title, '🚩 انطبق فلتر الانضمام');
  assert.strictEqual(json.author.name, 'fwert.4');
  assert.strictEqual(json.fields.length, 2, 'الحقول الفاضية تتشال');
  assert.strictEqual(json.footer.text, '<t:1:f> | التحقق');
  assert.ok(json.thumbnail.url);
});

test('buildEmbed ما يرميش على URL غير صالح', () => {
  const embed = buildEmbed({ title: 'x', thumbnail: 'not-a-url', image: 'javascript:alert(1)' });
  const json = embed.toJSON();
  assert.strictEqual(json.thumbnail, undefined);
  assert.strictEqual(json.image, undefined);
});

test('إيمبد فلتر الانضمام: العنوان والحقول واللون', () => {
  const guild = fakeGuild();
  const user = fakeUser('111', { ageDays: 4, avatar: null });
  const member = fakeMember(guild, user);
  const result = joinFilter.evaluateJoin({
    member,
    config: { enabled: true, minAccountAgeDays: 7, requireAvatar: true, action: 'log' }
  });
  assert.strictEqual(result.matched, true);
  const spec = joinFilter.buildFilterMatch({ member, result });
  const embed = buildEmbed(spec).toJSON();
  assert.strictEqual(embed.title, '🚩 انطبق فلتر الانضمام');
  assert.strictEqual(embed.color, COLORS.warn);
  assert.deepStrictEqual(embed.fields.map((f) => f.name), ['العضو', 'الإجراء', 'وقت الانضمام', 'الفلاتر المطابقة']);
  assert.strictEqual(embed.fields[1].value, 'log');
  assert.match(embed.fields[3].value, /عمر الحساب أقل من 7 يوم/);
  assert.match(embed.fields[3].value, /بدون صورة شخصية/);
  assert.match(embed.footer.text, /التحقق$/);
});

test('إيمبد تجاوز البوابة: سماوي وفيه السبب', () => {
  const guild = fakeGuild();
  const member = fakeMember(guild, fakeUser('222'));
  const embed = buildEmbed(joinFilter.buildBypass({ member, reason: 'immunity' })).toJSON();
  assert.strictEqual(embed.title, '⏭ تخطى بوابة التحقق كاملة');
  assert.strictEqual(embed.color, COLORS.cyan);
  assert.strictEqual(embed.fields.find((f) => f.name === 'السبب').value, 'immunity');
});

test('إيمبدات الحضور: دخول أخضر وخروج تلقائي ذهبي', () => {
  const checkin = buildEmbed(staffEmbeds.checkIn({ userId: '5' })).toJSON();
  assert.strictEqual(checkin.title, '🟢 تسجيل دخول');
  assert.strictEqual(checkin.color, COLORS.success);
  assert.match(checkin.description, /<@5>/);

  const out = buildEmbed(staffEmbeds.checkOut({ userId: '5', durationMs: 3600000, automatic: true })).toJSON();
  assert.strictEqual(out.title, '⏰ تسجيل خروج تلقائي');
  assert.strictEqual(out.color, COLORS.warn);
  assert.match(out.description, /بسبب عدم النشاط/);
  assert.strictEqual(out.fields[0].name, 'مدة الحضور');
});

test('إيمبد منح رتبة: الحقول المطلوبة واللون الأخضر', () => {
  const guild = fakeGuild();
  const member = fakeMember(guild, fakeUser('333', { username: 'راكان' }), ['r1']);
  const embed = buildEmbed(roles.buildRoleAdd({ member, roles: [{ id: 'r1' }] })).toJSON();
  assert.strictEqual(embed.title, '➕ تم منح الرتبة');
  assert.strictEqual(embed.color, COLORS.success);
  assert.deepStrictEqual(embed.fields.map((f) => f.name), ['المشرف', 'العضو', 'الرتبة', 'المصدر']);
  assert.match(embed.fields[2].value, /<@&r1>/);
});

test('إيمبدات النشاط الصوتي: 10 صفوف بترتيب الساعات', () => {
  const entries = Array.from({ length: 12 }, (_, i) => ({ userId: String(i), seconds: 3600 * (12 - i), inVoice: i === 0, name: `عضو${i}` }));
  const embed = buildEmbed(staffEmbeds.voiceTop({ entries, limit: 10 })).toJSON();
  assert.strictEqual(embed.fields.length, 10);
  assert.match(embed.fields[0].name, /1\. عضو0/);
  assert.match(embed.title, /آخر 10/);
});
