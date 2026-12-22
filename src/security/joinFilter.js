'use strict';

const { COLORS } = require('../core/colors');
const { footer, rel } = require('../core/embeds');
const { formatDuration } = require('../core/format');

/**
 * فلتر الانضمام (كشف الحسابات):
 * - عمر الحساب أقل من الحد (افتراضي 7 أيام)
 * - بدون صورة شخصية
 * - فيه رتبة تجاوز أو مستثنى → يتخطى البوابة (immunity)
 */
function evaluateJoin({ member, config = {}, now = Date.now() }) {
  const user = member.user;
  const out = { matched: false, filters: [], bypass: null, action: config.action || 'log', ageDays: 0 };

  if (!user || user.bot) {
    out.bypass = { reason: 'بوت' };
    return out;
  }

  const ageMs = Math.max(0, now - (user.createdTimestamp || now));
  out.ageDays = ageMs / 86400000;

  const bypassRoles = config.bypassRoleIds || [];
  const whitelist = config.whitelistUserIds || [];
  const memberRoles = member.roles && member.roles.cache ? [...member.roles.cache.keys()] : [];
  const hasBypassRole = memberRoles.some((id) => bypassRoles.includes(id));

  if (whitelist.includes(user.id)) {
    out.bypass = { reason: 'immunity' };
    return out;
  }
  if (hasBypassRole) {
    out.bypass = { reason: 'immunity' };
    return out;
  }

  const minDays = config.minAccountAgeDays == null ? 7 : Number(config.minAccountAgeDays);
  if (minDays > 0 && out.ageDays < minDays) {
    out.filters.push(`عمر الحساب أقل من ${minDays} يوم (عمره ${Math.max(0, Math.floor(out.ageDays))} يوم)`);
  }
  if (config.requireAvatar !== false && !user.avatar) {
    out.filters.push('بدون صورة شخصية');
  }

  out.matched = out.filters.length > 0;
  return out;
}

function userAuthor(user) {
  return { name: user.username || 'عضو', iconURL: user.displayAvatarURL ? user.displayAvatarURL({ size: 128 }) : undefined };
}

function avatarOf(user) {
  return user.displayAvatarURL ? user.displayAvatarURL({ size: 256 }) : undefined;
}

function buildFilterMatch({ member, result, now = Date.now() }) {
  const user = member.user;
  const actionLabel = result.action === 'kick' ? 'طرد' : 'log';
  return {
    color: COLORS.warn,
    author: userAuthor(user),
    title: '🚩 انطبق فلتر الانضمام',
    description: `<@${user.id}> انطبق عليه أحد فلاتر الانضمام وقت دخوله.`,
    fields: [
      { name: 'العضو', value: `<@${user.id}>\n${user.id}` },
      { name: 'الإجراء', value: actionLabel },
      { name: 'وقت الانضمام', value: rel(member.joinedTimestamp || now) },
      { name: 'الفلاتر المطابقة', value: result.filters.join('\n') }
    ],
    thumbnail: avatarOf(user),
    footerText: footer('التحقق', now)
  };
}

function buildBypass({ member, reason = 'immunity', now = Date.now() }) {
  const user = member.user;
  return {
    color: COLORS.cyan,
    author: userAuthor(user),
    title: '⏭ تخطى بوابة التحقق كاملة',
    description: `<@${user.id}> تخطى بوابة التحقق.`,
    fields: [
      { name: 'العضو', value: `<@${user.id}>\n${user.id}` },
      { name: 'السبب', value: reason }
    ],
    thumbnail: avatarOf(user),
    footerText: footer('التحقق', now)
  };
}

/**
 * ينفّذ الفلتر عند دخول عضو: يسجّل في روم كشف الحسابات، ويطرد لو الإجراء طرد.
 * kickFn اختياري — يسهل الاختبار بدون ديسكورد.
 */
async function handleJoin({ member, logger, store, now = Date.now(), kickFn = null }) {
  const guildId = member.guild.id;
  const config = store.get(guildId, 'joinFilter', {});
  if (!config.enabled) return { status: 'skipped', reason: 'disabled' };

  const result = evaluateJoin({ member, config, now });

  if (result.bypass) {
    const sent = await logger.emit(member.guild, 'accountCheck', buildBypass({ member, reason: result.bypass.reason, now }));
    return { status: 'bypass', reason: result.bypass.reason, sent };
  }

  if (!result.matched) return { status: 'clean', sent: null };

  const sent = await logger.emit(member.guild, 'accountCheck', buildFilterMatch({ member, result, now }));

  if (result.action === 'kick') {
    try {
      const fn = kickFn || ((m, reason) => m.kick(reason));
      await fn(member, 'فلتر الانضمام: ' + result.filters.join(' | '));
      return { status: 'kicked', filters: result.filters, sent };
    } catch (err) {
      return { status: 'kick-failed', error: err && err.message, filters: result.filters, sent };
    }
  }

  return { status: 'logged', filters: result.filters, sent };
}

module.exports = { evaluateJoin, buildFilterMatch, buildBypass, handleJoin, formatDuration };
