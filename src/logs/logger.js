'use strict';

const { buildEmbed, footer } = require('../core/embeds');
const { getType } = require('./types');

/**
 * يرسل اللوق على رومه حسب إعدادات السيرفر.
 * كل نداء يرجع نتيجة واضحة (مرسل / متجاهل / خطأ) عشان الاختبارات والتشخيص.
 */
class Logger {
  constructor({ store, client = null, now = () => Date.now() }) {
    this.store = store;
    this.client = client;
    this.now = now;
    this.recent = []; // آخر العمليات — للتشخيص
  }

  channelIdFor(guildId, typeKey) {
    const channels = this.store.get(guildId, 'logs.channels', {}) || {};
    return channels[typeKey] || null;
  }

  isEnabled(guildId, typeKey) {
    const enabled = this.store.get(guildId, 'logs.enabled', {}) || {};
    return enabled[typeKey] !== false; // مفعّل افتراضياً لو محدد له روم
  }

  /**
   * spec: {author, title, description, fields, color, thumbnail, image, footerText}
   * يرجع {status:'sent'|'skipped'|'error', reason, messageId}
   */
  async emit(guild, typeKey, spec = {}) {
    const type = getType(typeKey);
    if (!type) return { status: 'error', reason: 'unknown-type' };
    const guildId = guild.id;
    const channelId = this.channelIdFor(guildId, typeKey);
    if (!channelId) return { status: 'skipped', reason: 'no-channel', type: typeKey };
    if (!this.isEnabled(guildId, typeKey)) return { status: 'skipped', reason: 'disabled', type: typeKey };

    const channel = guild.channels.cache.get(channelId) || (await this._fetchChannel(guild, channelId));
    if (!channel) return { status: 'skipped', reason: 'channel-missing', type: typeKey };

    const embed = buildEmbed({
      color: spec.color !== undefined ? spec.color : type.color,
      author: spec.author,
      title: spec.title,
      description: spec.description,
      fields: spec.fields,
      thumbnail: spec.thumbnail,
      image: spec.image,
      footerText: spec.footerText || footer(type.label, this.now())
    });

    try {
      const sent = await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
      this.recent.push({ type: typeKey, guildId, at: this.now(), messageId: sent.id });
      if (this.recent.length > 50) this.recent.shift();
      return { status: 'sent', messageId: sent.id, type: typeKey };
    } catch (err) {
      return { status: 'error', reason: err && err.message, type: typeKey };
    }
  }

  async _fetchChannel(guild, channelId) {
    try {
      return await guild.channels.fetch(channelId);
    } catch (_) {
      return null;
    }
  }
}

module.exports = { Logger };
