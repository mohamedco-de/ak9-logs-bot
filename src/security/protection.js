'use strict';

const { COLORS } = require('../core/colors');
const { footer } = require('../core/embeds');

const KIND_LABELS = {
  ban: 'باند جماعي',
  kick: 'طرد جماعي',
  channelDelete: 'حذف رومات',
  roleDelete: 'حذف رتب',
  roleCreate: 'انشاء رتب'
};

/**
 * حماية السيرفر: يرصد الحركات الجماعية في نافذة زمنية قصيرة ويطلّع تنبيه.
 * افتراضياً تنبيه فقط (log) — لو punish مفعّل يقدر ينفّذ إجراء عبر onPunish.
 */
class Protection {
  constructor({ store, logger = null, now = () => Date.now(), cooldownMs = 30000 }) {
    this.store = store;
    this.logger = logger;
    this.now = now;
    this.cooldownMs = cooldownMs;
    this.events = new Map(); // guildId -> [{kind, actorId, at}]
    this.alerted = new Map(); // key -> at
  }

  config(guildId) {
    return this.store.get(guildId, 'protection', {}) || {};
  }

  record(guildId, kind, actorId) {
    const cfg = this.config(guildId);
    if (cfg.enabled === false) return { triggered: false, reason: 'disabled' };
    const list = this.events.get(guildId) || [];
    const at = this.now();
    const windowMs = (cfg.windowSeconds || 10) * 1000;
    list.push({ kind, actorId: actorId || 'unknown', at });
    // نظّف القديم
    const fresh = list.filter((e) => at - e.at <= windowMs);
    this.events.set(guildId, fresh);

    const sameActor = fresh.filter((e) => e.kind === kind && e.actorId === (actorId || 'unknown'));
    const threshold = (cfg.thresholds && cfg.thresholds[kind]) || 0;
    const triggered = threshold > 0 && sameActor.length >= threshold;
    return { triggered, count: sameActor.length, threshold, windowSeconds: cfg.windowSeconds || 10, actorId: actorId || 'unknown' };
  }

  buildAlert({ kind, info, now = Date.now() }) {
    return {
      color: COLORS.danger,
      title: '🚨 حماية السيرفر — حركة جماعية',
      description: `تم رصد ${KIND_LABELS[kind] || kind} خلال ${info.windowSeconds} ثانية.`,
      fields: [
        { name: 'العضو', value: info.actorId && info.actorId !== 'unknown' ? `<@${info.actorId}>\n${info.actorId}` : 'غير معروف' },
        { name: 'الإجراء', value: KIND_LABELS[kind] || kind },
        { name: 'العدد', value: `${info.count} خلال ${info.windowSeconds} ثانية (الحد ${info.threshold})` }
      ],
      footerText: footer('حماية السيرفر', now)
    };
  }

  async check(guild, kind, actorId, opts = {}) {
    const info = this.record(guild.id, kind, actorId);
    if (!info.triggered) return { status: 'ok', info };
    const key = `${guild.id}:${kind}:${info.actorId}`;
    const last = this.alerted.get(key);
    const at = this.now();
    if (last !== undefined && at - last < this.cooldownMs) return { status: 'cooldown', info };
    this.alerted.set(key, at);

    const cfg = this.config(guild.id);
    let sent = null;
    if (this.logger) {
      sent = await this.logger.emit(guild, 'serverProtection', this.buildAlert({ kind, info, now: at }));
    }
    if (cfg.punish && typeof opts.onPunish === 'function') {
      await opts.onPunish(guild, info.actorId, kind).catch(() => {});
    }
    return { status: 'alerted', info, sent };
  }
}

module.exports = { Protection, KIND_LABELS };
