'use strict';

/**
 * الرياكشن التلقائي:
 * - لكل روم إيموجي محدد، والبوت يحطه على كل رسالة جديدة في الروم ده.
 * - يتجاهل رسايله هو نفسه (ما يعملش لوب) ورسايل البوتات افتراضيًا.
 * - الإعدادات محفوظة في المخزن، فبتفضل شغالة بعد أي إعادة تشغيل.
 */

const CUSTOM_EMOJI = /^<a?:([a-zA-Z0-9_]{2,32}):(\d{17,20})>$/;
const BARE_CUSTOM = /^([a-zA-Z0-9_]{2,32}):(\d{17,20})$/;
const NAME_ONLY = /^:([a-zA-Z0-9_]{2,32}):$/;

function normalizeEmoji(raw) {
  if (raw === undefined || raw === null) return null;
  const value = String(raw).trim();
  if (!value) return null;
  const match = value.match(CUSTOM_EMOJI) || value.match(BARE_CUSTOM);
  if (match) {
    const animated = value.startsWith('<a:');
    return {
      key: `${animated ? 'a:' : ''}${match[1]}:${match[2]}`,
      react: animated ? `<a:${match[1]}:${match[2]}>` : `<:${match[1]}:${match[2]}>`,
      name: match[1],
      id: match[2],
      custom: true
    };
  }
  return { key: value, react: value, custom: false };
}

// إيموجي مكتوب بالاسم بس (:name:) محتاج السيرفر عشان نطلع منه الـ id
function emojiNameOnly(raw) {
  const match = String(raw || '').trim().match(NAME_ONLY);
  return match ? match[1] : null;
}

function channelEntry(config, channelId) {
  if (!config || !config.channels) return null;
  const entry = config.channels[channelId];
  if (!entry || !entry.emoji) return null;
  if (entry.enabled === false) return null;
  return entry;
}

function shouldReact(config, { channelId, authorId, authorBot = false, selfId = null } = {}) {
  if (!config || !channelId) return null;
  if (selfId && authorId === selfId) return null;
  if (authorBot && config.ignoreBots !== false) return null;
  return channelEntry(config, channelId);
}

class AutoReaction {
  constructor({ store }) {
    this.store = store;
  }

  config(guildId) {
    return this.store.get(guildId, 'autoReaction', {}) || {};
  }

  entry(guildId, channelId) {
    return channelEntry(this.config(guildId), channelId);
  }

  async handle(message) {
    if (!message || !message.guild) return { status: 'skipped', reason: 'dm' };
    const selfId = message.client && message.client.user ? message.client.user.id : null;
    const entry = shouldReact(this.config(message.guild.id), {
      channelId: message.channelId,
      authorId: message.author && message.author.id,
      authorBot: Boolean(message.author && message.author.bot),
      selfId
    });
    if (!entry) return { status: 'skipped', reason: 'not-target' };
    try {
      await message.react(entry.react || entry.emoji);
      return { status: 'reacted', emoji: entry.emoji, channelId: message.channelId };
    } catch (err) {
      return { status: 'error', reason: err && err.message, emoji: entry.emoji };
    }
  }
}

module.exports = { AutoReaction, shouldReact, normalizeEmoji, emojiNameOnly, channelEntry };
