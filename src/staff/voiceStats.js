'use strict';

const { shortDuration } = require('../core/format');

/**
 * إحصاء ساعات الحضور في القنوات الصوتية لكل عضو (لكل سيرفر).
 * - الجلسة الحالية محفوظة في المخزن (لو البوت أعاد التشغيل، الوقت ما يضيعش).
 * - الساعات المتراكمة في voice.totals.
 */
class VoiceStats {
  constructor({ store, now = () => Date.now() }) {
    this.store = store;
    this.now = now;
    this.lastStay = new Map(); // `${guildId}:${userId}` -> ms
  }

  sessions(guildId) {
    return this.store.get(guildId, 'voice.sessions', {}) || {};
  }

  totals(guildId) {
    return this.store.get(guildId, 'voice.totals', {}) || {};
  }

  start(guildId, userId, channelId, channelName = null) {
    const at = this.now();
    const sessions = { ...this.sessions(guildId) };
    const existing = sessions[userId];
    if (existing && existing.channelId === channelId) return existing;
    if (existing) this._commit(guildId, userId, existing, at);
    sessions[userId] = { channelId, channelName, since: at };
    this.store.set(guildId, 'voice.sessions', sessions);
    return sessions[userId];
  }

  stop(guildId, userId, channelName = null) {
    const at = this.now();
    const sessions = { ...this.sessions(guildId) };
    const existing = sessions[userId];
    if (!existing) return null;
    const stayed = Math.max(0, at - existing.since);
    this._commit(guildId, userId, { ...existing, channelName: channelName || existing.channelName }, at);
    delete sessions[userId];
    this.store.set(guildId, 'voice.sessions', sessions);
    this.lastStay.set(`${guildId}:${userId}`, stayed);
    return stayed;
  }

  _commit(guildId, userId, session, at) {
    const seconds = Math.max(0, Math.floor((at - session.since) / 1000));
    if (!seconds) return;
    const totals = { ...this.totals(guildId) };
    totals[userId] = (totals[userId] || 0) + seconds;
    this.store.set(guildId, 'voice.totals', totals);
  }

  lastStayedMs(guildId, userId) {
    return this.lastStay.get(`${guildId}:${userId}`) || null;
  }

  // الإجمالي المحفوظ + الوقت الحالي لو داخل الصوت
  total(guildId, userId) {
    const base = this.totals(guildId)[userId] || 0;
    const session = this.sessions(guildId)[userId];
    if (!session) return base;
    return base + Math.max(0, Math.floor((this.now() - session.since) / 1000));
  }

  isInVoice(guildId, userId) {
    return Boolean(this.sessions(guildId)[userId]);
  }

  /**
   * ترتيب النشاط الصوتي. userIds اختياري (مثلاً أعضاء رتبة الإدارة فقط).
   */
  top(guildId, { limit = 10, userIds = null, memberName = () => null } = {}) {
    const totals = this.totals(guildId);
    const sessions = this.sessions(guildId);
    const ids = new Set([...Object.keys(totals), ...Object.keys(sessions)]);
    const rows = [];
    for (const userId of ids) {
      if (userIds && !userIds.has(userId)) continue;
      const seconds = this.total(guildId, userId);
      if (seconds <= 0) continue;
      rows.push({ userId, seconds, inVoice: Boolean(sessions[userId]), name: memberName(userId) });
    }
    rows.sort((a, b) => b.seconds - a.seconds);
    return rows.slice(0, limit);
  }

  reset(guildId, userId = null) {
    if (userId) {
      const totals = { ...this.totals(guildId) };
      delete totals[userId];
      this.store.set(guildId, 'voice.totals', totals);
      return { reset: 1 };
    }
    this.store.set(guildId, 'voice.totals', {});
    return { reset: 'all' };
  }

  summary(guildId) {
    const totals = this.totals(guildId);
    const ids = Object.keys(totals);
    const total = ids.reduce((sum, id) => sum + (totals[id] || 0), 0);
    return { members: ids.length, totalSeconds: total, totalText: shortDuration(total) };
  }
}

module.exports = { VoiceStats };
