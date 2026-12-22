'use strict';

const { COLORS } = require('../core/colors');
const { footer } = require('../core/embeds');
const { truncate } = require('../core/format');
const { resolveActor, AuditLogEvent } = require('../core/audit');

function buildServerUpdate({ guild, changes, actor = null, now = Date.now() }) {
  return {
    color: COLORS.info,
    title: '🛠️ تعديل السيرفر',
    description: `تم تعديل إعدادات السيرفر **${guild.name}**.`,
    fields: [
      { name: 'التغييرات', value: truncate(changes.join('\n'), 900) },
      { name: 'المشرف', value: actor ? `<@${actor.id}>` : 'غير معروف' }
    ],
    thumbnail: guild.iconURL ? guild.iconURL({ size: 256 }) : undefined,
    footerText: footer('السيرفر', now)
  };
}

function buildEmoji({ guild, emoji, action, now = Date.now() }) {
  const labels = { create: 'انشاء ايموجي', update: 'تعديل ايموجي', delete: 'حذف ايموجي' };
  return {
    color: action === 'delete' ? COLORS.danger : action === 'update' ? COLORS.info : COLORS.success,
    title: '🖍️ تعديل الاموجيات',
    description: `تم ${labels[action] || 'تعديل'} **${emoji.name || 'ايموجي'}**.`,
    fields: [
      { name: 'الاسم', value: `${emoji.name || '—'}\n${emoji.id || ''}` },
      { name: 'النوع', value: emoji.animated ? 'متحرك' : 'ثابت' }
    ],
    thumbnail: emoji.imageURL ? emoji.imageURL() : undefined,
    footerText: footer('السيرفر', now)
  };
}

function buildFile({ guild, item, action, kind = 'ستيكر', now = Date.now() }) {
  const labels = { create: 'اضافة', update: 'تعديل', delete: 'حذف' };
  return {
    color: action === 'delete' ? COLORS.danger : COLORS.info,
    title: '📕 تعديل الملفات',
    description: `تم ${labels[action] || 'تعديل'} ${kind} **${item.name || '—'}**.`,
    fields: [
      { name: 'الاسم', value: `${item.name || '—'}\n${item.id || ''}` },
      { name: 'النوع', value: kind }
    ],
    footerText: footer('السيرفر', now)
  };
}

function diffGuild(oldGuild, newGuild) {
  const changes = [];
  if (oldGuild.name !== newGuild.name) changes.push(`الاسم: **${oldGuild.name}** ← **${newGuild.name}**`);
  if (oldGuild.icon !== newGuild.icon) changes.push('تم تغيير أيقونة السيرفر');
  if (oldGuild.banner !== newGuild.banner) changes.push('تم تغيير بانر السيرفر');
  if (oldGuild.verificationLevel !== newGuild.verificationLevel) changes.push('تم تغيير مستوى التحقق');
  if (oldGuild.afkChannelId !== newGuild.afkChannelId) changes.push('تم تغيير روم الخمول');
  if (oldGuild.systemChannelId !== newGuild.systemChannelId) changes.push('تم تغيير روم النظام');
  return changes;
}

async function onGuildUpdate(ctx) {
  const { guild, oldGuild, newGuild, logger } = ctx;
  const changes = diffGuild(oldGuild, newGuild);
  if (!changes.length) return { status: 'skipped', reason: 'no-change' };
  const actor = await resolveActor(guild, AuditLogEvent.GuildUpdate, guild.id);
  return logger.emit(guild, 'serverUpdate', buildServerUpdate({ guild: newGuild, changes, actor }));
}

async function onEmojiChange(ctx, action) {
  const { guild, emoji, logger } = ctx;
  return logger.emit(guild, 'emojiUpdate', buildEmoji({ guild, emoji, action }));
}

async function onStickerChange(ctx, action) {
  const { guild, sticker, logger } = ctx;
  return logger.emit(guild, 'fileUpdate', buildFile({ guild, item: sticker, action, kind: 'ستيكر' }));
}

async function onSoundboardChange(ctx, action) {
  const { guild, sound, logger } = ctx;
  return logger.emit(guild, 'fileUpdate', buildFile({ guild, item: sound, action, kind: 'ساوندبورد' }));
}

module.exports = { buildServerUpdate, buildEmoji, buildFile, diffGuild, onGuildUpdate, onEmojiChange, onStickerChange, onSoundboardChange };
