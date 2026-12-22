'use strict';

/**
 * الخط التلقائي:
 * - لما حد يرسل في روم محدد، البوت يبعت خط فاصل ويعمل رياكشن على رسالته.
 * - keepOne: يمسح الخط القديم عشان يفضل خط واحد بس في آخر الشات.
 */
function shouldRespond(config = {}, { channelId, authorBot = false, isCommand = false } = {}) {
  if (!config || config.enabled !== true) return false;
  if (authorBot) return false;
  if (isCommand) return false;
  const channels = config.channelIds || [];
  return channels.includes(channelId);
}

function lineText(config = {}) {
  return config.text || '━━━━━━━━━━━━━━━━━━━━';
}

class AutoLine {
  constructor({ store, client = null, now = () => Date.now() }) {
    this.store = store;
    this.client = client;
    this.now = now;
  }

  config(guildId) {
    return this.store.get(guildId, 'autoLine', {}) || {};
  }

  async handle(message, { isCommand = false } = {}) {
    const guildId = message.guild ? message.guild.id : null;
    if (!guildId) return { status: 'skipped', reason: 'dm' };
    const cfg = this.config(guildId);
    if (!shouldRespond(cfg, { channelId: message.channelId, authorBot: message.author && message.author.bot, isCommand })) {
      return { status: 'skipped', reason: 'not-target' };
    }

    const channel = message.channel;
    const lastIds = { ...(cfg.lastMessageId || {}) };
    const previousId = lastIds[message.channelId];

    let deleted = false;
    if (cfg.keepOne && previousId && channel && channel.messages && typeof channel.messages.fetch === 'function') {
      try {
        const previous = await channel.messages.fetch(previousId);
        if (previous && previous.deletable !== false) {
          await previous.delete();
          deleted = true;
        }
      } catch (_) {
        /* الرسالة قديمة أو انمسحت */
      }
    }

    let sentId = null;
    try {
      const sent = await channel.send({ content: lineText(cfg), allowedMentions: { parse: [] } });
      sentId = sent.id;
      lastIds[message.channelId] = sentId;
      this.store.set(guildId, 'autoLine.lastMessageId', lastIds);
    } catch (err) {
      return { status: 'error', reason: err && err.message, deleted };
    }

    let reacted = false;
    if (cfg.reaction) {
      try {
        await message.react(cfg.reaction);
        reacted = true;
      } catch (_) {
        /* إيموجي غير صالح أو ما عنده صلاحية */
      }
    }

    return { status: 'sent', messageId: sentId, deleted, reacted };
  }
}

module.exports = { AutoLine, shouldRespond, lineText };
