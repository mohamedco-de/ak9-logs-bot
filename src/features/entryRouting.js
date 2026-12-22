'use strict';

/**
 * توجيه الدخول:
 * - تحدد رتبة وروم، وأي عضو يدخل السيرفر وعنده الرتبة دي البوت يبعته رسالة ترحيب
 *   في الروم ده مع منشن له.
 * - أكتر من رتبة/روم في نفس الوقت، وكل واحدة تتفعّل وتتوقف لوحدها.
 * - الإعدادات في المخزن، فبتفضل بعد أي إعادة تشغيل.
 */

const DEFAULT_TEMPLATE = 'تم تسجيل دخول الإداري {منشن}';

function formatMessage(template, { memberId, roleName = '', guildName = '', username = '' } = {}) {
  const text = String(template || DEFAULT_TEMPLATE);
  return text
    .replace(/\{منشن\}/g, `<@${memberId}>`)
    .replace(/\{العضو\}/g, username || 'عضو')
    .replace(/\{الرتبة\}/g, roleName || '')
    .replace(/\{السيرفر\}/g, guildName || '')
    .trim();
}

// كل الروابط المفعّلة اللي العضو بيطابقها (ممكن يكون عنده أكتر من رتبة مظبوطة)
function pairsFor(config, roleIds = []) {
  const roles = (config && config.roles) || {};
  const out = [];
  for (const roleId of roleIds) {
    const pair = roles[roleId];
    if (!pair || !pair.channelId) continue;
    if (pair.enabled === false) continue;
    out.push({ roleId, channelId: pair.channelId, message: pair.message || DEFAULT_TEMPLATE });
  }
  return out;
}

class EntryRouting {
  constructor({ store }) {
    this.store = store;
  }

  config(guildId) {
    return this.store.get(guildId, 'entry', {}) || {};
  }

  pairs(guildId, roleIds) {
    return pairsFor(this.config(guildId), roleIds);
  }

  async handle(member) {
    if (!member || !member.guild) return { status: 'skipped', reason: 'no-guild' };
    if (member.user && member.user.bot) return { status: 'skipped', reason: 'bot' };
    const guild = member.guild;
    const roleIds = member.roles && member.roles.cache ? [...member.roles.cache.keys()] : [];
    const matched = this.pairs(guild.id, roleIds);
    if (!matched.length) return { status: 'skipped', reason: 'no-match' };

    const sent = [];
    const failed = [];
    for (const pair of matched) {
      const channel = guild.channels.cache.get(pair.channelId);
      if (!channel || typeof channel.send !== 'function') {
        failed.push({ roleId: pair.roleId, reason: 'channel-missing' });
        continue;
      }
      const role = guild.roles.cache.get(pair.roleId);
      const content = formatMessage(pair.message, {
        memberId: member.id,
        roleName: role ? role.name : '',
        guildName: guild.name || '',
        username: member.user ? member.user.username : ''
      });
      try {
        const message = await channel.send({ content, allowedMentions: { users: [member.id], roles: [], parse: [] } });
        sent.push({ roleId: pair.roleId, channelId: pair.channelId, messageId: message && message.id });
      } catch (err) {
        failed.push({ roleId: pair.roleId, reason: err && err.message });
      }
    }
    return { status: sent.length ? 'sent' : 'failed', sent, failed };
  }
}

module.exports = { EntryRouting, pairsFor, formatMessage, DEFAULT_TEMPLATE };
