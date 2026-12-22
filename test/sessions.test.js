'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { StaffSessions } = require('../src/staff/sessions');
const { tmpStore, fakeGuild, fakeUser, fakeMember } = require('./helpers');

function setup({ inactivityMinutes = 15 } = {}) {
  const store = tmpStore();
  let clock = 1_000_000;
  const now = () => clock;
  const events = [];
  const staff = new StaffSessions({ store, now, emit: (e) => events.push(e) });
  store.set('g1', 'staff', { roleIds: ['staff'], channelIds: ['c1'], inactivityMinutes });
  const guild = fakeGuild('g1');
  return {
    store,
    staff,
    events,
    guild,
    advance: (ms) => { clock += ms; },
    member: fakeMember(guild, fakeUser('u1'), ['staff']),
    outsider: fakeMember(guild, fakeUser('u2'), ['other'])
  };
}

test('أول رسالة من صاحب الرتبة في روم المتابعة = تسجيل دخول', async () => {
  const { staff, events, member } = setup();
  const r = await staff.message('g1', member, 'c1');
  assert.strictEqual(r.action, 'checked-in');
  assert.strictEqual(events.length, 1);
  assert.strictEqual(events[0].kind, 'checkin');
});

test('رسالة تانية ما تسجلش دخول جديد لكن تجدد النشاط', async () => {
  const { staff, events, member, advance } = setup();
  await staff.message('g1', member, 'c1');
  advance(60000);
  const r = await staff.message('g1', member, 'c1');
  assert.strictEqual(r.action, 'activity');
  assert.strictEqual(events.filter((e) => e.kind === 'checkin').length, 1);
});

test('عضو بدون الرتبة أو في روم تاني → تجاهل', async () => {
  const { staff, outsider, member } = setup();
  assert.strictEqual((await staff.message('g1', outsider, 'c1')).reason, 'no-role');
  assert.strictEqual((await staff.message('g1', member, 'other-channel')).reason, 'no-channel');
});

test('بعد مدة الخمول → خروج تلقائي بسبب عدم النشاط', async () => {
  const { staff, events, member, advance } = setup({ inactivityMinutes: 15 });
  await staff.message('g1', member, 'c1');
  advance(16 * 60000);
  const closed = await staff.sweep('g1');
  assert.deepStrictEqual(closed, ['u1']);
  const checkout = events.find((e) => e.kind === 'checkout');
  assert.ok(checkout);
  assert.strictEqual(checkout.automatic, true);
  assert.ok(checkout.durationMs >= 15 * 60000);
  assert.deepStrictEqual(staff.openSessions('g1'), []);
});

test('نشاط مستمر يمنع الخروج التلقائي', async () => {
  const { staff, events, member, advance } = setup({ inactivityMinutes: 15 });
  await staff.message('g1', member, 'c1');
  advance(10 * 60000);
  await staff.message('g1', member, 'c1');
  advance(10 * 60000);
  const closed = await staff.sweep('g1');
  assert.deepStrictEqual(closed, []);
  assert.strictEqual(events.filter((e) => e.kind === 'checkout').length, 0);
});

test('الجلسات تبقى بعد إعادة التشغيل (محفوظة في المخزن)', async () => {
  const { staff, store, member } = setup();
  await staff.message('g1', member, 'c1');
  const staff2 = new StaffSessions({ store, emit: () => {} });
  assert.strictEqual(staff2.openSessions('g1').length, 1);
});

test('الخروج اليدوي', async () => {
  const { staff, events, member } = setup();
  await staff.message('g1', member, 'c1');
  const r = await staff.checkOut('g1', 'u1', { automatic: false });
  assert.strictEqual(r.action, 'checked-out');
  assert.strictEqual(events.find((e) => e.kind === 'checkout').automatic, false);
});
