'use strict';

const { COLORS } = require('../core/colors');
const { footer, rel } = require('../core/embeds');
const { formatDuration, truncate } = require('../core/format');
const { resolveActor, AuditLogEvent } = require('../core/audit');

function userAuthor(user) {
  return { name: user.username || user.tag || 'عضو', iconURL: user.displayAvatarURL ? user.displayAvatarURL({ size: 128 }) : undefined };
}

function accountAgeDays(user, now = Date.now()) {
  const created = user && user.createdTimestamp ? user.createdTimestamp : now;
  return Math.max(0, (now - created) / 86400000);
}

// ── انضمام عضو ─────────────────────────────────────────────
function buildJoin({ member, invite = null, now = Date.now() }) {
  const fields = [
    { name: 'العضو', value: `<@${member.id}>\n${member.id}` },
    { name: 'وقت الانضمام', value: rel(now) },
    { name: 'عمر الحساب', value: `${Math.floor(accountAgeDays(member.user, now))} يوم` }
  ];
  if (invite && invite.code) {
    fields.push({
      name: 'الدعوة',
      value: `\`${invite.code}\`${invite.inviterId ? ` — من <@${invite.inviterId}>` : ''}${invite.uses != null ? ` (الاستخدامات: ${invite.uses})` : ''}`
    });
  }
  return {
    color: COLORS.success,
    author: userAuthor(member.user),
    title: '🏃 انضمام عضو',
    description: `<@${member.id}> انضم إلى السيرفر.`,
    fields,
    thumbnail: member.user.displayAvatarURL ? member.user.displayAvatarURL({ size: 256 }) : undefined,
    footerText: footer('الأعضاء', now)
  };
}

async function onJoin(ctx) {
  const { member, logger, invite } = ctx;
  return logger.emit(member.guild, 'memberJoin', buildJoin({ member, invite }));
}

// ── خروج عضو / طرد ────────────────────────────────────────
function buildLeave({ member, kickedBy = null, now = Date.now() }) {
  const joinedAt = member.joinedTimestamp || null;
  const fields = [
    { name: 'العضو', value: `<@${member.id}>\n${member.id}` },
    { name: 'وقت الانضمام', value: joinedAt ? rel(joinedAt) : 'غير معروف' },
    { name: 'مدة البقاء', value: joinedAt ? formatDuration(now - joinedAt) : 'غير معروف' }
  ];
  const roles = member.roles && member.roles.cache ? member.roles.cache.filter((r) => r.id !== member.guild.id).map((r) => `<@&${r.id}>`) : [];
  if (roles.length) fields.push({ name: 'الرتب', value: truncate(roles.join(' '), 900) });
  return {
    color: kickedBy ? COLORS.danger : COLORS.warn,
    author: userAuthor(member.user),
    title: kickedBy ? '🚫 طرد عضو' : '🏃 خروج عضو',
    description: kickedBy
      ? `تم طرد <@${member.id}> من السيرفر بواسطة <@${kickedBy.id}>.`
      : `<@${member.id}> غادر السيرفر.`,
    fields,
    thumbnail: member.user.displayAvatarURL ? member.user.displayAvatarURL({ size: 256 }) : undefined,
    footerText: footer('الأعضاء', now)
  };
}

async function onLeave(ctx) {
  const { member, logger, guild } = ctx;
  const actor = await resolveActor(guild, AuditLogEvent.MemberKick, member.id);
  if (actor) {
    const spec = buildLeave({ member, kickedBy: actor });
    return logger.emit(guild, 'memberKick', spec);
  }
  return logger.emit(guild, 'memberLeave', buildLeave({ member }));
}

// ── باند / فك باند ────────────────────────────────────────
function buildBan({ guild, user, actor = null, reason = null, now = Date.now() }) {
  return {
    color: COLORS.danger,
    author: userAuthor(user),
    title: '⛔ باند عضو',
    description: `تم حظر <@${user.id}> من السيرفر${actor ? ` بواسطة <@${actor.id}>` : ''}.`,
    fields: [
      { name: 'العضو', value: `<@${user.id}>\n${user.id}` },
      { name: 'المشرف', value: actor ? `<@${actor.id}>` : 'غير معروف' },
      { name: 'السبب', value: reason ? truncate(reason, 500) : 'بدون سبب' }
    ],
    thumbnail: user.displayAvatarURL ? user.displayAvatarURL({ size: 256 }) : undefined,
    footerText: footer('الأعضاء', now)
  };
}

async function onBan(ctx) {
  const { guild, user, logger } = ctx;
  const entry = await fetchBanEntry(guild, user.id);
  const spec = buildBan({ guild, user, actor: entry.actor, reason: entry.reason });
  return logger.emit(guild, 'memberBan', spec);
}

async function fetchBanEntry(guild, userId) {
  try {
    const logs = await guild.fetchAuditLogs({ type: AuditLogEvent.MemberBanAdd, limit: 6 });
    const now = Date.now();
    for (const entry of logs.entries.values()) {
      if (now - entry.createdTimestamp > 15000) continue;
      if (entry.target && entry.target.id === userId) {
        return { actor: entry.executor, reason: entry.reason };
      }
    }
  } catch (_) {}
  return { actor: null, reason: null };
}

function buildUnban({ guild, user, actor = null, now = Date.now() }) {
  return {
    color: COLORS.success,
    author: userAuthor(user),
    title: '⛔ فك باند',
    description: `تم فك الحظر عن <@${user.id}>${actor ? ` بواسطة <@${actor.id}>` : ''}.`,
    fields: [
      { name: 'العضو', value: `<@${user.id}>\n${user.id}` },
      { name: 'المشرف', value: actor ? `<@${actor.id}>` : 'غير معروف' }
    ],
    thumbnail: user.displayAvatarURL ? user.displayAvatarURL({ size: 256 }) : undefined,
    footerText: footer('الأعضاء', now)
  };
}

async function onUnban(ctx) {
  const { guild, user, logger } = ctx;
  const actor = await resolveActor(guild, AuditLogEvent.MemberBanRemove, user.id);
  return logger.emit(guild, 'memberUnban', buildUnban({ guild, user, actor }));
}

// ── تايم أوت + تغيّر الاسم ────────────────────────────────
function buildTimeout({ member, until = null, actor = null, now = Date.now() }) {
  const active = until && until > now;
  return {
    color: active ? COLORS.warn : COLORS.info,
    author: userAuthor(member.user),
    title: active ? '⚖️ تايم أوت' : '⚖️ فك تايم أوت',
    description: active
      ? `تم إعطاء <@${member.id}> تايم أوت${actor ? ` بواسطة <@${actor.id}>` : ''}.`
      : `تم فك التايم أوت عن <@${member.id}>.`,
    fields: [
      { name: 'العضو', value: `<@${member.id}>\n${member.id}` },
      { name: active ? 'المدة' : 'الحالة', value: active ? formatDuration(until - now) : 'انتهى/انفك' },
      { name: 'المشرف', value: actor ? `<@${actor.id}>` : 'غير معروف' }
    ],
    thumbnail: member.user.displayAvatarURL ? member.user.displayAvatarURL({ size: 256 }) : undefined,
    footerText: footer('الأعضاء', now)
  };
}

function buildNameChange({ member, before, after, now = Date.now() }) {
  return {
    color: COLORS.info,
    author: userAuthor(member.user),
    title: '🖊️ تغير اسم',
    description: `تم تغيير اسم <@${member.id}>.`,
    fields: [
      { name: 'العضو', value: `<@${member.id}>\n${member.id}` },
      { name: 'الاسم القديم', value: truncate(before || '—', 300) },
      { name: 'الاسم الجديد', value: truncate(after || '—', 300) }
    ],
    thumbnail: member.user.displayAvatarURL ? member.user.displayAvatarURL({ size: 256 }) : undefined,
    footerText: footer('الأعضاء', now)
  };
}

async function onMemberUpdate(ctx) {
  const { guild, oldMember, newMember, logger } = ctx;
  const results = [];
  const beforeNick = oldMember.nickname || oldMember.user.username;
  const afterNick = newMember.nickname || newMember.user.username;
  if (beforeNick !== afterNick) {
    results.push(await logger.emit(guild, 'nameChange', buildNameChange({ member: newMember, before: beforeNick, after: afterNick })));
  }
  const beforeTimeout = oldMember.communicationDisabledUntilTimestamp || 0;
  const afterTimeout = newMember.communicationDisabledUntilTimestamp || 0;
  if (beforeTimeout !== afterTimeout) {
    const actor = afterTimeout ? await resolveActor(guild, AuditLogEvent.MemberUpdate, newMember.id) : null;
    results.push(await logger.emit(guild, 'memberTimeout', buildTimeout({ member: newMember, until: afterTimeout, actor })));
  }
  return results;
}

module.exports = {
  buildJoin,
  buildLeave,
  buildBan,
  buildUnban,
  buildTimeout,
  buildNameChange,
  onJoin,
  onLeave,
  onBan,
  onUnban,
  onMemberUpdate,
  accountAgeDays
};
