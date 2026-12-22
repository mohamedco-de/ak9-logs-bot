'use strict';

const { COLORS } = require('../core/colors');
const { footer } = require('../core/embeds');
const { truncate } = require('../core/format');
const { resolveActor, AuditLogEvent } = require('../core/audit');

function messageUrl(message) {
  try {
    return message.url || `https://discord.com/channels/${message.guild.id}/${message.channel.id}/${message.id}`;
  } catch (_) {
    return undefined;
  }
}

function attachmentsText(message) {
  const files = message.attachments ? [...message.attachments.values()] : [];
  if (!files.length) return 'لا يوجد';
  return files.map((f) => f.name).join(', ');
}

function buildMessageEdit({ message, before, after, now = Date.now() }) {
  return {
    color: COLORS.info,
    author: { name: message.author.username, iconURL: message.author.displayAvatarURL ? message.author.displayAvatarURL({ size: 128 }) : undefined },
    title: '✏️ تعديل رسالة',
    description: `تم تعديل رسالة <@${message.author.id}> في <#${message.channel.id}>.`,
    fields: [
      { name: 'العضو', value: `<@${message.author.id}>\n${message.author.id}` },
      { name: 'الروم', value: `<#${message.channel.id}>` },
      { name: 'قبل', value: truncate(before || '—', 900) },
      { name: 'بعد', value: truncate(after || '—', 900) },
      { name: 'الرابط', value: messageUrl(message) || '—' }
    ],
    thumbnail: message.author.displayAvatarURL ? message.author.displayAvatarURL({ size: 256 }) : undefined,
    footerText: footer('الرسائل', now)
  };
}

function buildMessageDelete({ message, content = null, actor = null, now = Date.now() }) {
  const author = message.author || { id: '0', username: 'غير معروف', bot: false };
  const fields = [
    { name: 'العضو', value: author.id && author.id !== '0' ? `<@${author.id}>\n${author.id}` : 'غير معروف' },
    { name: 'الروم', value: `<#${message.channel.id}>` },
    { name: 'المحتوى', value: truncate(content || '—', 900) },
    { name: 'المرفقات', value: attachmentsText(message) }
  ];
  if (actor) fields.push({ name: 'حذفها', value: `<@${actor.id}>` });
  return {
    color: COLORS.warn,
    author: author.username ? { name: author.username, iconURL: author.displayAvatarURL ? author.displayAvatarURL({ size: 128 }) : undefined } : undefined,
    title: '📄 حذف رسالة',
    description: `تم حذف رسالة${author.id && author.id !== '0' ? ` <@${author.id}>` : ''} في <#${message.channel.id}>.`,
    fields,
    thumbnail: author.displayAvatarURL ? author.displayAvatarURL({ size: 256 }) : undefined,
    footerText: footer('الرسائل', now)
  };
}

function buildBulkDelete({ channel, messages, actor = null, now = Date.now() }) {
  const list = messages ? [...messages.values()] : [];
  return {
    color: COLORS.warn,
    title: '📁 حذف رسائل (جماعي)',
    description: `تم حذف ${list.length} رسالة من <#${channel.id}>.`,
    fields: [
      { name: 'الروم', value: `<#${channel.id}>` },
      { name: 'العدد', value: String(list.length) },
      { name: 'المشرف', value: actor ? `<@${actor.id}>` : 'غير معروف' }
    ],
    footerText: footer('الرسائل', now)
  };
}

async function onMessageUpdate(ctx) {
  const { guild, oldMessage, newMessage, logger } = ctx;
  if (!newMessage.author || newMessage.author.bot) return { status: 'skipped', reason: 'bot' };
  if (oldMessage.content === newMessage.content) return { status: 'skipped', reason: 'no-change' };
  const spec = buildMessageEdit({ message: newMessage, before: oldMessage.content, after: newMessage.content });
  return logger.emit(guild, 'messageEdit', spec);
}

async function onMessageDelete(ctx) {
  const { guild, message, logger } = ctx;
  if (message.author && message.author.bot) return { status: 'skipped', reason: 'bot' };
  const actor = await resolveActor(guild, AuditLogEvent.MessageDelete, message.author ? message.author.id : undefined);
  return logger.emit(guild, 'messageDelete', buildMessageDelete({ message, content: message.content, actor }));
}

async function onMessageBulkDelete(ctx) {
  const { guild, messages, channel, logger } = ctx;
  const actor = await resolveActor(guild, AuditLogEvent.MessageBulkDelete, channel.id);
  return logger.emit(guild, 'bulkDelete', buildBulkDelete({ channel, messages, actor }));
}

module.exports = {
  messageUrl,
  buildMessageEdit,
  buildMessageDelete,
  buildBulkDelete,
  onMessageUpdate,
  onMessageDelete,
  onMessageBulkDelete
};
