'use strict';

const { ChannelType, PermissionFlagsBits } = require('discord.js');
const { LOG_TYPES, typeChoices, getType, CATEGORIES } = require('../logs/types');
const { okEmbed, infoEmbed, errorEmbed } = require('./context');
const { COLORS } = require('../core/colors');

const logCommand = {
  name: 'لوق',
  aliases: ['log', 'لوج'],
  description: 'تحديد روم اللوق لنوع معيّن (أو تعطيله)',
  options: [
    { name: 'النوع', description: 'نوع اللوق', type: 'string', required: true, choices: typeChoices },
    { name: 'الروم', description: 'الروم اللي يتسجل فيه اللوق', type: 'channel', required: false },
    { name: 'الحالة', description: 'تفعيل أو تعطيل هذا النوع', type: 'boolean', required: false }
  ],
  async run(ctx) {
    const type = getType(ctx.options['النوع']);
    if (!type) return ctx.reply({ embeds: [errorEmbed('نوع اللوق غير معروف.')] });
    const channel = ctx.options['الروم'];
    const enabled = ctx.options['الحالة'];

    const channels = { ...(ctx.store.get(ctx.guild.id, 'logs.channels', {}) || {}) };
    const states = { ...(ctx.store.get(ctx.guild.id, 'logs.enabled', {}) || {}) };

    if (channel) {
      channels[type.key] = channel.id;
      if (enabled === undefined) states[type.key] = true;
    }
    if (enabled !== undefined) states[type.key] = !!enabled;
    if (!channel && enabled === undefined) {
      return ctx.reply({ embeds: [errorEmbed('حدد روم أو حالة (تفعيل/تعطيل).')] });
    }

    ctx.store.set(ctx.guild.id, 'logs.channels', channels);
    ctx.store.set(ctx.guild.id, 'logs.enabled', states);

    return ctx.reply({
      embeds: [
        okEmbed('تم الحفظ', `نوع اللوق: **${type.label}**`, [
          { name: 'الروم', value: channel ? `<#${channel.id}>` : channels[type.key] ? `<#${channels[type.key]}>` : 'غير محدد' },
          { name: 'الحالة', value: states[type.key] === false ? 'معطّل' : 'مفعّل' }
        ])
      ]
    });
  }
};

const logsCommand = {
  name: 'لوقات',
  aliases: ['logs', 'اللوقات'],
  description: 'إنشاء كل رومات اللوقات مرة واحدة بأسمائها وربطها تلقائياً',
  options: [
    { name: 'الكاتيجوري', description: 'اسم الكاتيجوري اللي تتجمع فيه الرومات', type: 'string', required: false },
    { name: 'رتبة_مشاهدة', description: 'رتبة مسموح لها تشوف اللوقات (غير @everyone)', type: 'role', required: false },
    { name: 'انشاء', description: 'إنشاء الرومات الناقصة (افتراضي: نعم)', type: 'boolean', required: false }
  ],
  async run(ctx) {
    const categoryName = ctx.options['الكاتيجوري'] || 'لوقات السيرفر';
    const viewRole = ctx.options['رتبة_مشاهدة'] || null;
    const shouldCreate = ctx.options['انشاء'] !== false;

    const channels = { ...(ctx.store.get(ctx.guild.id, 'logs.channels', {}) || {}) };
    const states = { ...(ctx.store.get(ctx.guild.id, 'logs.enabled', {}) || {}) };

    let category = ctx.guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && c.name === categoryName);
    let created = 0;
    let reused = 0;
    const errors = [];

    if (shouldCreate) {
      if (!category) {
        try {
          category = await ctx.guild.channels.create({
            name: categoryName,
            type: ChannelType.GuildCategory,
            permissionOverwrites: [
              { id: ctx.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
              ...(viewRole ? [{ id: viewRole.id, allow: [PermissionFlagsBits.ViewChannel] }] : [])
            ]
          });
        } catch (err) {
          return ctx.reply({ embeds: [errorEmbed('ما قدرت أنشئ الكاتيجوري: ' + (err.message || err))] });
        }
      }

      for (const type of LOG_TYPES) {
        if (channels[type.key] && ctx.guild.channels.cache.get(channels[type.key])) {
          reused += 1;
          continue;
        }
        try {
          const channel = await ctx.guild.channels.create({
            name: type.name,
            type: ChannelType.GuildText,
            parent: category.id,
            topic: `لوق: ${type.label}`,
            permissionOverwrites: [
              { id: ctx.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
              ...(viewRole ? [{ id: viewRole.id, allow: [PermissionFlagsBits.ViewChannel] }] : [])
            ]
          });
          channels[type.key] = channel.id;
          states[type.key] = true;
          created += 1;
          if (ctx.interaction && ctx.interaction.deferred && created % 5 === 0) {
            await ctx.interaction
              .editReply({ content: `جاري إنشاء رومات اللوقات… ${created}/${LOG_TYPES.length}` })
              .catch(() => {});
          }
        } catch (err) {
          errors.push(`${type.label}: ${err.message || err}${err.code ? ` (${err.code})` : ''}`);
        }
      }
    }

    ctx.store.set(ctx.guild.id, 'logs.channels', channels);
    ctx.store.set(ctx.guild.id, 'logs.enabled', states);

    const linked = Object.keys(channels).length;
    return ctx.reply({
      embeds: [
        okEmbed(
          'رومات اللوقات',
          `تم تجهيز اللوقات: **${linked}** نوع من **${LOG_TYPES.length}**.`,
          [
            { name: 'تم إنشاؤها', value: String(created) },
            { name: 'كانت موجودة', value: String(reused) },
            { name: 'الكاتيجوري', value: category ? category.name : categoryName },
            ...(errors.length ? [{ name: 'أخطاء', value: errors.slice(0, 8).join('\n') }] : [])
          ]
        )
      ]
    });
  }
};

const prefixCommand = {
  name: 'بادئة',
  aliases: ['prefix'],
  description: 'تغيير بادئة أوامر النص لهذا السيرفر',
  options: [{ name: 'البادئة', description: 'مثال: ! أو . أو ?', type: 'string', required: true }],
  async run(ctx) {
    const prefix = String(ctx.options['البادئة'] || '').trim().slice(0, 3);
    if (!prefix) return ctx.reply({ embeds: [errorEmbed('البادئة فاضية.')] });
    ctx.store.set(ctx.guild.id, 'prefix', prefix);
    return ctx.reply({ embeds: [okEmbed('تم تغيير البادئة', `الأوامر النصية الآن تبدأ بـ \`${prefix}\``)] });
  }
};

const settingsCommand = {
  name: 'اعدادات',
  aliases: ['settings', 'الاعدادات'],
  description: 'عرض كل إعدادات اللوقات والفلتر والمتابعة والخط',
  options: [],
  async run(ctx) {
    const g = ctx.guild.id;
    const store = ctx.store;
    const channels = store.get(g, 'logs.channels', {}) || {};
    const linked = Object.keys(channels).length;
    const filter = store.get(g, 'joinFilter', {}) || {};
    const staff = store.get(g, 'staff', {}) || {};
    const line = store.get(g, 'autoLine', {}) || {};
    const prot = store.get(g, 'protection', {}) || {};

    const byCategory = {};
    for (const type of LOG_TYPES) {
      byCategory[type.category] = byCategory[type.category] || { linked: 0, total: 0 };
      byCategory[type.category].total += 1;
      if (channels[type.key]) byCategory[type.category].linked += 1;
    }

    return ctx.reply({
      embeds: [
        infoEmbed('إعدادات البوت', 'كل الإعدادات محفوظة لكل سيرفر لوحده.', [
          { name: 'رومات اللوقات', value: `${linked} / ${LOG_TYPES.length}` },
          {
            name: 'التصنيفات',
            value: Object.entries(byCategory)
              .map(([key, v]) => `${CATEGORIES[key] || key}: ${v.linked}/${v.total}`)
              .join('\n')
          },
          {
            name: 'فلتر الانضمام',
            value: filter.enabled
              ? `مفعّل — أقل عمر ${filter.minAccountAgeDays} يوم، صورة شخصية: ${filter.requireAvatar ? 'مطلوبة' : 'غير مطلوبة'}، الإجراء: ${filter.action === 'kick' ? 'طرد' : 'تسجيل فقط'}، رتب تجاوز: ${(filter.bypassRoleIds || []).length}`
              : 'معطّل'
          },
          {
            name: 'متابعة الإدارة',
            value: `رتب: ${(staff.roleIds || []).length} | رومات: ${(staff.channelIds || []).length} | الخمول: ${staff.inactivityMinutes} دقيقة`
          },
          { name: 'الخط التلقائي', value: line.enabled ? `مفعّل في ${(line.channelIds || []).length} روم — رياكشن: ${line.reaction || 'بدون'}` : 'معطّل' },
          { name: 'حماية السيرفر', value: prot.enabled === false ? 'معطّلة' : `مفعّلة — نافذة ${prot.windowSeconds} ثانية${prot.punish ? ' (معاقبة مفعّلة)' : ''}` },
          { name: 'البادئة', value: `\`${ctx.prefix}\`` }
        ])
      ]
    });
  }
};

module.exports = { logCommand, logsCommand, prefixCommand, settingsCommand, COLORS };
