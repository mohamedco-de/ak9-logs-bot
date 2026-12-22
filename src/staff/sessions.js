'use strict';

/**
 * متابعة الإدارة:
 * - رتبة محددة + رومات محددة → أول رسالة من صاحب الرتبة في أحد الرومات تسجّل "دخول".
 * - كل رسالة جديدة تجدد النشاط.
 * - لو عدت مدة الخمول → "خروج تلقائي بسبب عدم النشاط".
 * الجلسات محفوظة في المخزن، فلو البوت أعاد التشغيل ما يضيعش الحضور.
 */
class StaffSessions {
  constructor({ store, now = () => Date.now(), emit = () => {}, inactivityDefaultMinutes = 15 }) {
    this.store = store;
    this.now = now;
    this.emit = emit;
    this.inactivityDefaultMinutes = inactivityDefaultMinutes;
  }

  config(guildId) {
    return this.store.get(guildId, 'staff', {}) || {};
  }

  isTrackedRole(guildId, member) {
    const cfg = this.config(guildId);
    const roles = cfg.roleIds || [];
    if (!roles.length) return false;
    if (!member || !member.roles || !member.roles.cache) return false;
    return roles.some((id) => member.roles.cache.has(id));
  }

  isTrackedChannel(guildId, channelId) {
    const cfg = this.config(guildId);
    const channels = cfg.channelIds || [];
    return channels.includes(channelId);
  }

  sessions(guildId) {
    return this.store.get(guildId, 'staff.sessions', {}) || {};
  }

  openSessions(guildId) {
    const all = this.sessions(guildId);
    return Object.entries(all).map(([userId, s]) => ({ userId, ...s }));
  }

  inactivityMs(guildId) {
    const cfg = this.config(guildId);
    const minutes = cfg.inactivityMinutes == null ? this.inactivityDefaultMinutes : Number(cfg.inactivityMinutes);
    return Math.max(1, minutes) * 60000;
  }

  /**
   * يستدعى مع كل رسالة. يرجع {action:'checked-in'|'activity'|'ignored', ...}
   */
  async message(guildId, member, channelId) {
    if (!this.isTrackedRole(guildId, member)) return { action: 'ignored', reason: 'no-role' };
    if (!this.isTrackedChannel(guildId, channelId)) return { action: 'ignored', reason: 'no-channel' };
    if (member.user && member.user.bot) return { action: 'ignored', reason: 'bot' };

    const at = this.now();
    const all = { ...this.sessions(guildId) };
    const existing = all[member.id];
    if (!existing) {
      all[member.id] = { since: at, lastActivity: at, channelId };
      this.store.set(guildId, 'staff.sessions', all);
      await this.emit({ kind: 'checkin', guildId, userId: member.id, since: at, at, channelId });
      return { action: 'checked-in', since: at };
    }
    all[member.id] = { ...existing, lastActivity: at, channelId };
    this.store.set(guildId, 'staff.sessions', all);
    return { action: 'activity', since: existing.since };
  }

  async checkOut(guildId, userId, { automatic = true, now = null } = {}) {
    const at = now || this.now();
    const all = { ...this.sessions(guildId) };
    const session = all[userId];
    if (!session) return { action: 'none' };
    delete all[userId];
    this.store.set(guildId, 'staff.sessions', all);
    await this.emit({
      kind: 'checkout',
      guildId,
      userId,
      since: session.since,
      at,
      automatic,
      durationMs: at - session.since
    });
    return { action: 'checked-out', durationMs: at - session.since };
  }

  // يقفل الجلسات اللي عدت مدة الخمول — يتنادى كل دقيقة
  async sweep(guildId) {
    const at = this.now();
    const limit = this.inactivityMs(guildId);
    const all = this.sessions(guildId);
    const closed = [];
    for (const [userId, session] of Object.entries(all)) {
      if (at - (session.lastActivity || session.since) >= limit) {
        await this.checkOut(guildId, userId, { automatic: true, now: at });
        closed.push(userId);
      }
    }
    return closed;
  }

  async sweepAll() {
    const closed = [];
    for (const guildId of this.store.allGuildIds()) {
      const ids = await this.sweep(guildId);
      if (ids.length) closed.push({ guildId, ids });
    }
    return closed;
  }
}

module.exports = { StaffSessions };
