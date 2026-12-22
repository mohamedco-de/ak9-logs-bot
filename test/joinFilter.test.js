'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { evaluateJoin, handleJoin } = require('../src/security/joinFilter');
const { tmpStore, fakeGuild, fakeUser, fakeMember, fakeChannel } = require('./helpers');

function setup() {
  const store = tmpStore();
  const guild = fakeGuild('g1');
  const channel = guild._addChannel(fakeChannel('c-check', 'كشف حسابات'));
  store.set('g1', 'logs.channels', { accountCheck: 'c-check' });
  const logger = {
    sent: [],
    async emit(g, type, spec) {
      this.sent.push({ type, spec });
      return { status: 'sent' };
    }
  };
  return { store, guild, channel, logger };
}

test('حساب قديم مع صورة شخصية → نظيف', () => {
  const { guild } = setup();
  const member = fakeMember(guild, fakeUser('1', { ageDays: 100, avatar: 'a' }));
  const r = evaluateJoin({ member, config: { minAccountAgeDays: 7, requireAvatar: true } });
  assert.strictEqual(r.matched, false);
});

test('حساب عمره 4 أيام → ينطبق عليه الفلتر', () => {
  const { guild } = setup();
  const member = fakeMember(guild, fakeUser('2', { ageDays: 4 }));
  const r = evaluateJoin({ member, config: { minAccountAgeDays: 7, requireAvatar: true } });
  assert.strictEqual(r.matched, true);
  assert.strictEqual(r.filters.length, 1);
  assert.match(r.filters[0], /عمره 4 يوم/);
});

test('بدون صورة شخصية → ينطبق', () => {
  const { guild } = setup();
  const member = fakeMember(guild, fakeUser('3', { ageDays: 30, avatar: null }));
  const r = evaluateJoin({ member, config: { minAccountAgeDays: 7, requireAvatar: true } });
  assert.deepStrictEqual(r.filters, ['بدون صورة شخصية']);
});

test('رتبة تجاوز → immunity', () => {
  const { guild } = setup();
  const member = fakeMember(guild, fakeUser('4', { ageDays: 1, avatar: null }), ['bypass']);
  const r = evaluateJoin({ member, config: { minAccountAgeDays: 7, bypassRoleIds: ['bypass'] } });
  assert.strictEqual(r.matched, false);
  assert.strictEqual(r.bypass.reason, 'immunity');
});

test('عضو في قائمة الاستثناء → immunity', () => {
  const { guild } = setup();
  const member = fakeMember(guild, fakeUser('5', { ageDays: 1 }));
  const r = evaluateJoin({ member, config: { minAccountAgeDays: 7, whitelistUserIds: ['5'] } });
  assert.strictEqual(r.bypass.reason, 'immunity');
});

test('البوتات تتخطى البوابة', () => {
  const { guild } = setup();
  const member = fakeMember(guild, fakeUser('6', { bot: true, ageDays: 0 }));
  const r = evaluateJoin({ member, config: { minAccountAgeDays: 7 } });
  assert.strictEqual(r.bypass.reason, 'بوت');
});

test('handleJoin: يسجل في روم كشف الحسابات', async () => {
  const { store, guild, logger } = setup();
  store.set('g1', 'joinFilter', { enabled: true, minAccountAgeDays: 7, requireAvatar: true, action: 'log' });
  const member = fakeMember(guild, fakeUser('7', { ageDays: 2 }));
  const res = await handleJoin({ member, logger, store });
  assert.strictEqual(res.status, 'logged');
  assert.strictEqual(logger.sent.length, 1);
  assert.strictEqual(logger.sent[0].type, 'accountCheck');
});

test('handleJoin: الإجراء "طرد" ينفّذ الطرد', async () => {
  const { store, guild, logger } = setup();
  store.set('g1', 'joinFilter', { enabled: true, minAccountAgeDays: 7, action: 'kick' });
  const member = fakeMember(guild, fakeUser('8', { ageDays: 1 }));
  let kicked = null;
  const res = await handleJoin({ member, logger, store, kickFn: async (m) => { kicked = m.id; } });
  assert.strictEqual(res.status, 'kicked');
  assert.strictEqual(kicked, '8');
});

test('handleJoin: معطّل → ما يسجلش', async () => {
  const { store, guild, logger } = setup();
  store.set('g1', 'joinFilter', { enabled: false });
  const res = await handleJoin({ member: fakeMember(guild, fakeUser('9')), logger, store });
  assert.strictEqual(res.status, 'skipped');
  assert.strictEqual(logger.sent.length, 0);
});
