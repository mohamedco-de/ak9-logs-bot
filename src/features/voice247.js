'use strict';

/**
 * الروم الصوتي 24/7:
 * - تحدد روم صوتي، البوت يدخله ويفضل فيه.
 * - لو اتحرك من الروم أو طلع (أو الاتصال وقع) بيرجع لوحده بعد شوية، وبيرجع كمان
 *   بعد أي إعادة تشغيل للبوت.
 * - الإعداد في المخزن لكل سيرفر، فبيفضل بعد الريستارت.
 */

const { joinVoiceChannel, getVoiceConnection, VoiceConnectionStatus, entersState } = require('@discordjs/voice');
const { PermissionFlagsBits } = require('discord.js');

// تأخير الرجوع بالتدريج عشان ما نلفّش في حلقة لو الرجوع فشل
const RETRY_DELAYS = [3000, 8000, 20000, 45000];

class Voice247 {
  constructor({ store, client = null, logger = console }) {
    this.store = store;
    this.client = client;
    this.logger = logger;
    this.timers = new Map();
    this.attempts = new Map();
  }

  config(guildId) {
    return this.store.get(guildId, 'voice247', {}) || {};
  }

  homeChannel(guildId) {
    const cfg = this.config(guildId);
    if (!cfg || cfg.enabled === false || !cfg.channelId) return null;
    return cfg.channelId;
  }

  status(guildId) {
    const connection = getVoiceConnection(guildId);
    if (!connection) return 'لا يوجد اتصال';
    return connection.state ? connection.state.status : 'unknown';
  }

  currentChannel(guildId) {
    const connection = getVoiceConnection(guildId);
    if (!connection || connection.state.status === VoiceConnectionStatus.Destroyed) return null;
    return connection.joinConfig ? connection.joinConfig.channelId : null;
  }

  async join(guild, channelId) {
    const channel = guild.channels.cache.get(channelId);
    if (!channel) throw new Error('الروم الصوتي مش موجود في السيرفر (يمكن اتمسح).');

    // فحص الصلاحيات والامتلاء قبل ما نحاول ندخل، عشان السبب يبان بالظبط
    const me = guild.members ? guild.members.me : null;
    if (me && typeof channel.permissionsFor === 'function') {
      const perms = channel.permissionsFor(me);
      if (perms) {
        if (!perms.has(PermissionFlagsBits.ViewChannel)) {
          throw new Error('البوت مش عنده صلاحية **View Channel** في الروم ده.');
        }
        if (!perms.has(PermissionFlagsBits.Connect)) {
          throw new Error('البوت مش عنده صلاحية **Connect** في الروم ده.');
        }
      }
    }
    if (
      channel.userLimit &&
      channel.members &&
      channel.members.size >= channel.userLimit &&
      !(me && channel.members.has(me.id))
    ) {
      throw new Error(`الروم ممتلئ — الحد ${channel.userLimit} عضو.`);
    }

    const existing = getVoiceConnection(guild.id);
    if (
      existing &&
      existing.state.status !== VoiceConnectionStatus.Destroyed &&
      existing.joinConfig &&
      existing.joinConfig.channelId === channelId
    ) {
      return existing;
    }
    if (existing) existing.destroy();

    const connection = joinVoiceChannel({
      channelId,
      guildId: guild.id,
      adapterCreator: guild.voiceAdapterCreator,
      selfDeaf: true,
      selfMute: false
    });

    connection.on(VoiceConnectionStatus.Disconnected, () => this.scheduleRejoin(guild.id));
    connection.on(VoiceConnectionStatus.Destroyed, () => this.scheduleRejoin(guild.id));

    try {
      await entersState(connection, VoiceConnectionStatus.Ready, 20000);
      this.attempts.delete(guild.id);
      this.logger.log(`[AK9] دخل الروم الصوتي ${channelId}`);
    } catch (err) {
      const status = connection.state ? connection.state.status : 'unknown';
      this.logger.error(`[AK9] فشل الدخول للروم الصوتي ${channelId}: ${err && err.message} (${status})`);
      try {
        connection.destroy();
      } catch (_) {}
      throw new Error(`الاتصال بالروم الصوتي فشل (الحالة: ${status}).`);
    }
    return connection;
  }

  async leave(guildId) {
    const timer = this.timers.get(guildId);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(guildId);
    }
    this.attempts.delete(guildId);
    const connection = getVoiceConnection(guildId);
    if (connection) connection.destroy();
  }

  scheduleRejoin(guildId) {
    if (!this.homeChannel(guildId)) return null;
    if (this.timers.has(guildId)) return this.timers.get(guildId);
    const attempt = this.attempts.get(guildId) || 0;
    const delay = RETRY_DELAYS[Math.min(attempt, RETRY_DELAYS.length - 1)];
    this.attempts.set(guildId, attempt + 1);

    const timer = setTimeout(async () => {
      this.timers.delete(guildId);
      const guild = this.client && this.client.guilds ? this.client.guilds.cache.get(guildId) : null;
      if (!guild) return;
      const home = this.homeChannel(guildId);
      if (!home) return;
      try {
        await this.join(guild, home);
        this.logger.log(`[AK9] رجع للروم الصوتي ${home}`);
      } catch (err) {
        this.logger.error('[AK9] voice247 rejoin:', err.message);
        this.scheduleRejoin(guildId);
      }
    }, delay);
    if (timer.unref) timer.unref();
    this.timers.set(guildId, timer);
    return timer;
  }

  // البوت نفسه اتحرك أو طلع من الروم
  async onSelfUpdate(newState) {
    const guildId = newState.guild ? newState.guild.id : null;
    if (!guildId) return;
    const home = this.homeChannel(guildId);
    if (!home) return;
    if (newState.channelId === home) {
      this.attempts.delete(guildId);
      return;
    }
    this.scheduleRejoin(guildId);
  }

  async ensure(guild) {
    const home = this.homeChannel(guild.id);
    if (!home) return null;
    try {
      return await this.join(guild, home);
    } catch (err) {
      this.logger.error('[AK9] voice247 join:', err.message);
      this.scheduleRejoin(guild.id);
      return null;
    }
  }

  async stopForGuild(guildId) {
    const cfg = { ...this.config(guildId), enabled: false };
    this.store.set(guildId, 'voice247', cfg);
    await this.leave(guildId);
    return cfg;
  }
}

module.exports = { Voice247, RETRY_DELAYS };
