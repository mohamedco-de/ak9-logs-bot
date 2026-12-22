'use strict';

const { okEmbed, errorEmbed, infoEmbed } = require('./context');
const { DEFAULT_TEMPLATE } = require('../features/entryRouting');

function channelLabel(ctx, id) {
  const found = ctx.guild.channels && ctx.guild.channels.cache ? ctx.guild.channels.cache.get(id) : null;
  return found ? `<#${id}>` : `<#${id}>`;
}

function roleLabel(ctx, id) {
  const found = ctx.guild.roles && ctx.guild.roles.cache ? ctx.guild.roles.cache.get(id) : null;
  return found ? `<@&${id}>` : `<@&${id}>`;
}

const entryCommand = {
  name: 'دخول',
  aliases: ['توجيه', 'entry', 'route'],
  description: 'توجيه الدخول: عضو عنده رتبة معينة يتعمله ترحيب بمنشن في روم تحدده',
  options: [
    { name: 'رتبة', description: 'الرتبة اللي عليها التوجيه', type: 'role', required: false },
    { name: 'روم', description: 'الروم اللي يتبعت فيه الترحيب', type: 'channel', required: false },
    { name: 'رسالة', description: 'نص الترحيب (يدعم {منشن} و{الرتبة} و{العضو} و{السيرفر})', type: 'string', required: false },
    { name: 'تفعيل', description: 'تشغيل أو إيقاف التوجيه للرتبة دي', type: 'boolean', required: false }
  ],
  async run(ctx) {
    const g = ctx.guild.id;
    const cfg = { ...(ctx.store.get(g, 'entry', {}) || {}) };
    cfg.roles = { ...(cfg.roles || {}) };

    const role = ctx.options['رتبة'];
    const channel = ctx.options['روم'];
    const message = ctx.options['رسالة'];
    const enable = ctx.options['تفعيل'];
    const changed = [];

    if ((channel || message !== undefined) && !role) {
      return ctx.reply({
        embeds: [errorEmbed('حدد الرتبة كمان.\nمثال: `/دخول رتبة:@الإدارة روم:#الإدارة`')],
        allowedMentions: { parse: [] }
      });
    }

    if (role && (channel || message !== undefined)) {
      const existing = cfg.roles[role.id] || {};
      cfg.roles[role.id] = {
        ...existing,
        channelId: channel ? channel.id : existing.channelId,
        message: message !== undefined ? String(message).slice(0, 500) : existing.message || DEFAULT_TEMPLATE,
        enabled: existing.enabled === undefined ? true : existing.enabled,
        updatedAt: Date.now()
      };
      if (!cfg.roles[role.id].channelId) {
        return ctx.reply({
          embeds: [errorEmbed(`حدد الروم للرتبة <@&${role.id}>.\nمثال: \`/دخول رتبة:@الإدارة روم:#الإدارة\``)],
          allowedMentions: { parse: [] }
        });
      }
      changed.push(`<@&${role.id}> ← <#${cfg.roles[role.id].channelId}>`);
    }

    if (role && channel === undefined && message === undefined && enable !== undefined) {
      const existing = cfg.roles[role.id];
      if (!existing || !existing.channelId) {
        return ctx.reply({
          embeds: [errorEmbed(`<@&${role.id}> مش مظبوطة على روم لسه.\nظبطها الأول: \`/دخول رتبة:@${role.name} روم:#الروم\``)],
          allowedMentions: { parse: [] }
        });
      }
      cfg.roles[role.id] = { ...existing, enabled: Boolean(enable) };
      changed.push(`<@&${role.id}>: ${enable ? 'شغال' : 'موقوف'}`);
    }

    if (changed.length) {
      ctx.store.set(g, 'entry', cfg);
      return ctx.reply({
        embeds: [okEmbed('تم تحديث توجيه الدخول', changed.join('\n'))],
        allowedMentions: { parse: [] }
      });
    }

    // عرض رتبة واحدة
    if (role) {
      const pair = cfg.roles[role.id];
      return ctx.reply({
        embeds: [
          infoEmbed(`توجيه الدخول — ${role.name}`, pair ? (pair.enabled === false ? 'موقوف' : 'شغال') : 'مش مظبوط', [
            { name: 'الروم', value: pair && pair.channelId ? `<#${pair.channelId}>` : 'لا يوجد' },
            { name: 'الرسالة', value: pair && pair.message ? pair.message.slice(0, 300) : DEFAULT_TEMPLATE }
          ])
        ],
        allowedMentions: { parse: [] }
      });
    }

    // القائمة
    const entries = Object.entries(cfg.roles);
    if (!entries.length) {
      return ctx.reply({
        embeds: [
          infoEmbed('توجيه الدخول', 'مفيش أي رتبة مظبوطة لسه.', [
            { name: 'طريقة الإضافة', value: '`/دخول رتبة:@الإدارة روم:#الإدارة`\nأو بالبادئة: `!دخول @الإدارة #الإدارة`' },
            { name: 'الرسالة الافتراضية', value: DEFAULT_TEMPLATE }
          ])
        ],
        allowedMentions: { parse: [] }
      });
    }

    const fields = entries.slice(0, 24).map(([roleId, pair]) => ({
      name: roleLabel(ctx, roleId),
      value: `${channelLabel(ctx, pair.channelId)} — ${pair.enabled === false ? 'موقوف' : 'شغال'}`,
      inline: true
    }));
    return ctx.reply({
      embeds: [infoEmbed('توجيه الدخول', `${entries.length} رتبة مظبوطة — أول ما عضو عنده الرتبة يدخل، البوت يرحب بيه بمنشن في الروم`, fields)],
      allowedMentions: { parse: [] }
    });
  }
};

module.exports = { entryCommand };
