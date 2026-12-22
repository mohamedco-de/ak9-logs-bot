'use strict';

const { COLORS } = require('../core/colors');
const { footer } = require('../core/embeds');
const { truncate } = require('../core/format');
const { resolveActor, AuditLogEvent } = require('../core/audit');

const TYPE_NAMES = {
  0: 'روم نصي',
  2: 'روم صوتي',
  4: 'كاتيجوري',
  5: 'روم إعلانات',
  13: 'روم ستيدج',
  15: 'منتدى',
  16: 'روم وسائط'
};

function typeName(type) {
  return TYPE_NAMES[type] || 'روم';
}

function channelRef(channel) {
  return `<#${channel.id}>\n${channel.name || channel.id}`;
}

function buildChannelCreate({ channel, actor = null, now = Date.now() }) {
  return {
    color: COLORS.success,
    title: '📮 انشاء روم',
    description: `تم إنشاء ${typeName(channel.type)}: <#${channel.id}>.`,
    fields: [
      { name: 'الروم', value: channelRef(channel) },
      { name: 'النوع', value: typeName(channel.type) },
      { name: 'المشرف', value: actor ? `<@${actor.id}>` : 'غير معروف' }
    ],
    footerText: footer('الرومات', now)
  };
}

function buildChannelDelete({ channel, actor = null, now = Date.now() }) {
  return {
    color: COLORS.danger,
    title: '🗑️ حذف روم',
    description: `تم حذف ${typeName(channel.type)} **${channel.name}**.`,
    fields: [
      { name: 'الروم', value: `${channel.name}\n${channel.id}` },
      { name: 'النوع', value: typeName(channel.type) },
      { name: 'المشرف', value: actor ? `<@${actor.id}>` : 'غير معروف' }
    ],
    footerText: footer('الرومات', now)
  };
}

function diffChannel(oldChannel, newChannel) {
  const changes = [];
  if (oldChannel.name !== newChannel.name) changes.push(`الاسم: **${oldChannel.name}** ← **${newChannel.name}**`);
  if (oldChannel.topic !== newChannel.topic) changes.push('تم تعديل الموضوع');
  if (oldChannel.nsfw !== newChannel.nsfw) changes.push(`المحتوى الحساس: ${oldChannel.nsfw ? 'نعم' : 'لا'} ← ${newChannel.nsfw ? 'نعم' : 'لا'}`);
  if (oldChannel.bitrate && newChannel.bitrate && oldChannel.bitrate !== newChannel.bitrate) changes.push(`جودة الصوت: ${oldChannel.bitrate} ← ${newChannel.bitrate}`);
  if (oldChannel.userLimit !== undefined && newChannel.userLimit !== undefined && oldChannel.userLimit !== newChannel.userLimit) {
    changes.push(`حد الأعضاء: ${oldChannel.userLimit || 'بلا حد'} ← ${newChannel.userLimit || 'بلا حد'}`);
  }
  if (oldChannel.parentId !== newChannel.parentId) changes.push('تم نقل الروم لكاتيجوري آخر');
  if (oldChannel.position !== newChannel.position) changes.push('تم تغيير الترتيب');
  return changes;
}

function overwriteSummary(overwrites) {
  const lines = [];
  const collection = overwrites && overwrites.cache ? overwrites.cache : overwrites;
  if (!collection) return lines;
  for (const ow of collection.values()) {
    const target = ow.type === 0 ? `<@&${ow.id}>` : `<@${ow.id}>`;
    const allowed = ow.allow && ow.allow.toArray ? ow.allow.toArray() : [];
    const denied = ow.deny && ow.deny.toArray ? ow.deny.toArray() : [];
    const bits = [];
    if (allowed.length) bits.push(`سماح: ${allowed.slice(0, 6).join(', ')}`);
    if (denied.length) bits.push(`منع: ${denied.slice(0, 6).join(', ')}`);
    if (bits.length) lines.push(`${target} — ${bits.join(' | ')}`);
  }
  return lines;
}

function buildChannelUpdate({ channel, changes, actor = null, now = Date.now() }) {
  return {
    color: COLORS.info,
    title: '✏️ تعديل روم',
    description: `تم تعديل الروم <#${channel.id}>.`,
    fields: [
      { name: 'الروم', value: channelRef(channel) },
      { name: 'التغييرات', value: truncate(changes.join('\n'), 900) },
      { name: 'المشرف', value: actor ? `<@${actor.id}>` : 'غير معروف' }
    ],
    footerText: footer('الرومات', now)
  };
}

function buildChannelPerms({ channel, changes, actor = null, now = Date.now() }) {
  return {
    color: COLORS.warn,
    title: '🛡️ صلاحيات روم',
    description: `تم تعديل صلاحيات الروم <#${channel.id}>.`,
    fields: [
      { name: 'الروم', value: channelRef(channel) },
      { name: 'التغييرات', value: truncate(changes.join('\n'), 900) },
      { name: 'المشرف', value: actor ? `<@${actor.id}>` : 'غير معروف' }
    ],
    footerText: footer('الرومات', now)
  };
}

function buildInvite({ invite, action, actor = null, now = Date.now() }) {
  const isCreate = action === 'create';
  return {
    color: isCreate ? COLORS.success : COLORS.warn,
    title: isCreate ? '✉️ انشاء دعوة' : '✉️ حذف دعوة',
    description: isCreate ? 'تم إنشاء دعوة جديدة للسيرفر.' : 'تم حذف دعوة من السيرفر.',
    fields: [
      { name: 'الكود', value: `\`${invite.code}\`` },
      { name: 'الروم', value: invite.channel ? `<#${invite.channel.id}>` : 'غير معروف' },
      { name: 'المنشئ', value: invite.inviter ? `<@${invite.inviter.id}>` : actor ? `<@${actor.id}>` : 'غير معروف' },
      { name: 'الاستخدامات', value: `${invite.uses == null ? 0 : invite.uses}${invite.maxUses ? ` / ${invite.maxUses}` : ''}` },
      { name: 'ينتهي', value: invite.expiresTimestamp ? `<t:${Math.floor(invite.expiresTimestamp / 1000)}:f>` : 'لا ينتهي' }
    ],
    footerText: footer('الدعوات', now)
  };
}

// ── المعالجات ────────────────────────────────────────────
async function onChannelCreate(ctx) {
  const { guild, channel, logger } = ctx;
  const actor = await resolveActor(guild, AuditLogEvent.ChannelCreate, channel.id);
  return logger.emit(guild, 'channelCreate', buildChannelCreate({ channel, actor }));
}

async function onChannelDelete(ctx) {
  const { guild, channel, logger } = ctx;
  const actor = await resolveActor(guild, AuditLogEvent.ChannelDelete, channel.id);
  return logger.emit(guild, 'channelDelete', buildChannelDelete({ channel, actor }));
}

async function onChannelUpdate(ctx) {
  const { guild, oldChannel, newChannel, logger } = ctx;
  const results = [];
  const changes = diffChannel(oldChannel, newChannel);

  // لو الصلاحيات بس هي اللي اتغيرت → لوق صلاحيات الروم
  const oldPerms = overwriteSummary(oldChannel.permissionOverwrites);
  const newPerms = overwriteSummary(newChannel.permissionOverwrites);
  const permsChanged = oldPerms.join('|') !== newPerms.join('|');
  if (permsChanged) {
    const actor = await resolveActor(guild, AuditLogEvent.ChannelOverwriteUpdate, newChannel.id);
    const added = newPerms.filter((line) => !oldPerms.includes(line));
    const removed = oldPerms.filter((line) => !newPerms.includes(line));
    const lines = [...added.map((l) => `➕ ${l}`), ...removed.map((l) => `➖ ${l}`)];
    results.push(
      await logger.emit(
        guild,
        'channelPerms',
        buildChannelPerms({ channel: newChannel, changes: lines.length ? lines : ['تم تعديل الصلاحيات'], actor })
      )
    );
  }

  if (changes.length) {
    const actor = await resolveActor(guild, AuditLogEvent.ChannelUpdate, newChannel.id);
    results.push(await logger.emit(guild, 'channelUpdate', buildChannelUpdate({ channel: newChannel, changes, actor })));
  }
  return results;
}

async function onInviteCreate(ctx) {
  const { guild, invite, logger } = ctx;
  return logger.emit(guild, 'invites', buildInvite({ invite, action: 'create' }));
}

async function onInviteDelete(ctx) {
  const { guild, invite, logger } = ctx;
  return logger.emit(guild, 'invites', buildInvite({ invite, action: 'delete' }));
}

module.exports = {
  typeName,
  diffChannel,
  overwriteSummary,
  buildChannelCreate,
  buildChannelDelete,
  buildChannelUpdate,
  buildChannelPerms,
  buildInvite,
  onChannelCreate,
  onChannelDelete,
  onChannelUpdate,
  onInviteCreate,
  onInviteDelete
};
