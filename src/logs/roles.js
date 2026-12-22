'use strict';

const { COLORS } = require('../core/colors');
const { footer } = require('../core/embeds');
const { truncate } = require('../core/format');
const { resolveActor, AuditLogEvent } = require('../core/audit');

// صلاحيات نعتبرها "خطيرة" لو ظهرت في رتبة
const DANGEROUS_PERMS = [
  ['Administrator', 'مدير عام (Administrator)'],
  ['ManageGuild', 'إدارة السيرفر'],
  ['ManageRoles', 'إدارة الرتب'],
  ['ManageChannels', 'إدارة الرومات'],
  ['BanMembers', 'حظر الأعضاء'],
  ['KickMembers', 'طرد الأعضاء'],
  ['ManageWebhooks', 'إدارة الويب هوك'],
  ['MentionEveryone', 'منشن الجميع'],
  ['ManageNicknames', 'تغيير الأسماء'],
  ['ModerateMembers', 'تايم أوت الأعضاء'],
  ['ManageMessages', 'إدارة الرسائل'],
  ['ManageGuildExpressions', 'إدارة الإيموجيات والستيكرز']
];

function memberAuthor(member) {
  return {
    name: member.user ? member.user.username : 'عضو',
    iconURL: member.user && member.user.displayAvatarURL ? member.user.displayAvatarURL({ size: 128 }) : undefined
  };
}

function avatarOf(member) {
  return member.user && member.user.displayAvatarURL ? member.user.displayAvatarURL({ size: 256 }) : undefined;
}

// ── إعطاء / إزالة رتبة ────────────────────────────────────
function buildRoleAdd({ member, roles, actor = null, source = 'تعديل يدوي', now = Date.now() }) {
  return {
    color: COLORS.success,
    author: memberAuthor(member),
    title: '➕ تم منح الرتبة',
    description: `تم منح <@${member.id}> ${roles.length} رتبة.`,
    fields: [
      { name: 'المشرف', value: actor ? `<@${actor.id}>` : 'غير معروف' },
      { name: 'العضو', value: `<@${member.id}>\n${member.id}` },
      { name: 'الرتبة', value: truncate(roles.map((r) => `<@&${r.id}>`).join(' '), 900) },
      { name: 'المصدر', value: source }
    ],
    thumbnail: avatarOf(member),
    footerText: footer('إدارة • الرتب', now)
  };
}

function buildRoleRemove({ member, roles, actor = null, source = 'تعديل يدوي', now = Date.now() }) {
  return {
    color: COLORS.warn,
    author: memberAuthor(member),
    title: '➖ تم إزالة الرتبة',
    description: `تم إزالة ${roles.length} رتبة من <@${member.id}>.`,
    fields: [
      { name: 'المشرف', value: actor ? `<@${actor.id}>` : 'غير معروف' },
      { name: 'العضو', value: `<@${member.id}>\n${member.id}` },
      { name: 'الرتبة', value: truncate(roles.map((r) => `<@&${r.id}>`).join(' '), 900) },
      { name: 'المصدر', value: source }
    ],
    thumbnail: avatarOf(member),
    footerText: footer('إدارة • الرتب', now)
  };
}

// ── منح رتبة إدارية ──────────────────────────────────────
function buildAdminGrant({ member, roles, actor = null, now = Date.now() }) {
  return {
    color: COLORS.purple,
    author: memberAuthor(member),
    title: '🎖️ منح رتبة إدارية',
    description: `تم منح <@${member.id}> رتبة إدارية.`,
    fields: [
      { name: 'العضو', value: `<@${member.id}>\n${member.id}` },
      { name: 'الرتبة', value: truncate(roles.map((r) => `<@&${r.id}>`).join(' '), 900) },
      { name: 'المشرف', value: actor ? `<@${actor.id}>` : 'غير معروف' }
    ],
    thumbnail: avatarOf(member),
    footerText: footer('إدارة • الرتب', now)
  };
}

// ── لوق تعيين التوظيف ────────────────────────────────────
function buildHiring({ member, roles, actor = null, now = Date.now() }) {
  return {
    color: COLORS.purple,
    author: memberAuthor(member),
    title: '🎖️ تعيين في الإدارة',
    description: `تم تعيين <@${member.id}> في فريق الإدارة.`,
    fields: [
      { name: 'العضو', value: `<@${member.id}>\n${member.id}` },
      { name: 'الرتبة', value: truncate(roles.map((r) => `<@&${r.id}>`).join(' '), 900) },
      { name: 'بواسطة', value: actor ? `<@${actor.id}>` : 'غير معروف' }
    ],
    thumbnail: avatarOf(member),
    footerText: footer('التوظيف', now)
  };
}

// ── إنشاء / حذف / تعديل رتبة ─────────────────────────────
function buildRoleCreate({ role, actor = null, now = Date.now() }) {
  return {
    color: COLORS.success,
    title: '🖍️ انشاء رتبة',
    description: `تم إنشاء الرتبة <@&${role.id}>.`,
    fields: [
      { name: 'الرتبة', value: `<@&${role.id}>\n${role.name}` },
      { name: 'اللون', value: role.hexColor || 'افتراضي' },
      { name: 'المشرف', value: actor ? `<@${actor.id}>` : 'غير معروف' }
    ],
    footerText: footer('إدارة • الرتب', now)
  };
}

function buildRoleDelete({ role, actor = null, now = Date.now() }) {
  return {
    color: COLORS.danger,
    title: '🗑️ حذف رتبة',
    description: `تم حذف الرتبة **${role.name}**.`,
    fields: [
      { name: 'الرتبة', value: `${role.name}\n${role.id}` },
      { name: 'اللون', value: role.hexColor || 'افتراضي' },
      { name: 'المشرف', value: actor ? `<@${actor.id}>` : 'غير معروف' }
    ],
    footerText: footer('إدارة • الرتب', now)
  };
}

function permissionLabels(perms) {
  const out = [];
  for (const [key, label] of DANGEROUS_PERMS) {
    if (perms && perms.has && perms.has(key)) out.push(label);
  }
  return out;
}

function buildRoleUpdate({ role, changes, dangerous = [], actor = null, now = Date.now() }) {
  const fields = [{ name: 'الرتبة', value: `<@&${role.id}>\n${role.name}` }];
  if (changes && changes.length) fields.push({ name: 'التغييرات', value: truncate(changes.join('\n'), 900) });
  if (dangerous.length) fields.push({ name: 'صلاحيات خطيرة', value: truncate(dangerous.join('\n'), 900) });
  fields.push({ name: 'المشرف', value: actor ? `<@${actor.id}>` : 'غير معروف' });
  return {
    color: dangerous.length ? COLORS.danger : COLORS.info,
    title: '✂️ تعديل رتبة',
    description: `تم تعديل الرتبة <@&${role.id}>.`,
    fields,
    footerText: footer('إدارة • الرتب', now)
  };
}

function buildDangerousPerms({ role, dangerous, actor = null, now = Date.now() }) {
  return {
    color: COLORS.danger,
    title: '🔴 صلاحيات خطيرة في رتبة',
    description: `الرتبة <@&${role.id}> حصلت على صلاحيات خطيرة.`,
    fields: [
      { name: 'الرتبة', value: `<@&${role.id}>\n${role.name}` },
      { name: 'الصلاحيات', value: truncate(dangerous.join('\n'), 900) },
      { name: 'المشرف', value: actor ? `<@${actor.id}>` : 'غير معروف' }
    ],
    footerText: footer('إدارة • الرتب', now)
  };
}

// ── المعالجات ────────────────────────────────────────────
async function onMemberRolesChanged(ctx) {
  const { guild, oldMember, newMember, logger, store } = ctx;
  const added = newMember.roles.cache.filter((r) => !oldMember.roles.cache.has(r.id));
  const removed = oldMember.roles.cache.filter((r) => !newMember.roles.cache.has(r.id));
  if (!added.size && !removed.size) return [];

  const actor = await resolveActor(guild, AuditLogEvent.MemberRoleUpdate, newMember.id);
  const results = [];

  if (added.size) {
    const roles = [...added.values()];
    results.push(await logger.emit(guild, 'roleAdd', buildRoleAdd({ member: newMember, roles, actor })));

    const adminRoles = store.get(guild.id, 'adminRoles', []) || [];
    const adminAdded = roles.filter((r) => adminRoles.includes(r.id));
    if (adminAdded.length) {
      results.push(await logger.emit(guild, 'adminRoleGrant', buildAdminGrant({ member: newMember, roles: adminAdded, actor })));
    }

    const hiringRoles = store.get(guild.id, 'hiring.roleIds', []) || [];
    const hired = roles.filter((r) => hiringRoles.includes(r.id));
    if (hired.length) {
      results.push(await logger.emit(guild, 'hiringLog', buildHiring({ member: newMember, roles: hired, actor })));
    }
  }

  if (removed.size) {
    results.push(await logger.emit(guild, 'roleRemove', buildRoleRemove({ member: newMember, roles: [...removed.values()], actor })));
  }
  return results;
}

async function onRoleCreate(ctx) {
  const { guild, role, logger } = ctx;
  const actor = await resolveActor(guild, AuditLogEvent.RoleCreate, role.id);
  return logger.emit(guild, 'roleCreate', buildRoleCreate({ role, actor }));
}

async function onRoleDelete(ctx) {
  const { guild, role, logger } = ctx;
  const actor = await resolveActor(guild, AuditLogEvent.RoleDelete, role.id);
  return logger.emit(guild, 'roleDelete', buildRoleDelete({ role, actor }));
}

function diffRole(oldRole, newRole) {
  const changes = [];
  if (oldRole.name !== newRole.name) changes.push(`الاسم: **${oldRole.name}** ← **${newRole.name}**`);
  if (oldRole.hexColor !== newRole.hexColor) changes.push(`اللون: ${oldRole.hexColor} ← ${newRole.hexColor}`);
  if (oldRole.hoist !== newRole.hoist) changes.push(`ظهور منفصل: ${oldRole.hoist ? 'نعم' : 'لا'} ← ${newRole.hoist ? 'نعم' : 'لا'}`);
  if (oldRole.mentionable !== newRole.mentionable) changes.push(`قابلة للمنشن: ${oldRole.mentionable ? 'نعم' : 'لا'} ← ${newRole.mentionable ? 'نعم' : 'لا'}`);
  if (oldRole.permissions.bitfield !== newRole.permissions.bitfield) changes.push('تم تعديل الصلاحيات');
  return changes;
}

async function onRoleUpdate(ctx) {
  const { guild, oldRole, newRole, logger } = ctx;
  const changes = diffRole(oldRole, newRole);
  if (!changes.length) return [];
  const actor = await resolveActor(guild, AuditLogEvent.RoleUpdate, newRole.id);
  const results = [];
  results.push(await logger.emit(guild, 'roleUpdate', buildRoleUpdate({ role: newRole, changes, actor })));

  // صلاحيات خطيرة: نبلّغ بس لو الصلاحيات زادت
  const before = permissionLabels(oldRole.permissions);
  const gained = permissionLabels(newRole.permissions).filter((label) => !before.includes(label));
  if (gained.length) {
    results.push(await logger.emit(guild, 'dangerousPerms', buildDangerousPerms({ role: newRole, dangerous: gained, actor })));
  }
  return results;
}

module.exports = {
  DANGEROUS_PERMS,
  permissionLabels,
  diffRole,
  buildRoleAdd,
  buildRoleRemove,
  buildAdminGrant,
  buildHiring,
  buildRoleCreate,
  buildRoleDelete,
  buildRoleUpdate,
  buildDangerousPerms,
  onMemberRolesChanged,
  onRoleCreate,
  onRoleDelete,
  onRoleUpdate
};
