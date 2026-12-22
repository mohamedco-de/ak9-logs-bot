'use strict';

const { okEmbed, errorEmbed, infoEmbed } = require('./context');

const lineCommand = {
  name: 'خط',
  aliases: ['line'],
  description: 'الخط التلقائي: لما حد يرسل في روم محدد البوت يبعت خط ويعمل رياكشن',
  options: [
    { name: 'روم', description: 'الروم المطلوب', type: 'channel', required: false },
    { name: 'النص', description: 'نص الخط الفاصل', type: 'string', required: false },
    { name: 'رياكشن', description: 'الإيموجي اللي يتفاعل به على الرسالة', type: 'string', required: false },
    { name: 'تفعيل', description: 'تشغيل أو إيقاف', type: 'boolean', required: false },
    { name: 'خط_واحد', description: 'يمسح الخط القديم ويخلي خط واحد فقط', type: 'boolean', required: false }
  ],
  async run(ctx) {
    const g = ctx.guild.id;
    const cfg = { ...(ctx.store.get(g, 'autoLine', {}) || {}) };
    const changed = [];

    if (ctx.options['روم']) {
      const channel = ctx.options['روم'];
      cfg.channelIds = Array.from(new Set([...(cfg.channelIds || []), channel.id]));
      if (cfg.enabled === undefined) cfg.enabled = true;
      changed.push(`روم: <#${channel.id}>`);
    }
    if (ctx.options['النص'] !== undefined) {
      cfg.text = String(ctx.options['النص']).slice(0, 100);
      changed.push(`النص: \`${cfg.text}\``);
    }
    if (ctx.options['رياكشن'] !== undefined) {
      cfg.reaction = String(ctx.options['رياكشن']).trim().slice(0, 20);
      changed.push(`الرياكشن: ${cfg.reaction}`);
    }
    if (ctx.options['تفعيل'] !== undefined) {
      cfg.enabled = !!ctx.options['تفعيل'];
      changed.push(`الحالة: ${cfg.enabled ? 'مفعّل' : 'معطّل'}`);
    }
    if (ctx.options['خط_واحد'] !== undefined) {
      cfg.keepOne = !!ctx.options['خط_واحد'];
      changed.push(`خط واحد: ${cfg.keepOne ? 'نعم' : 'لا'}`);
    }
    if (ctx.options['روم'] && ctx.options['تفعيل'] === undefined) cfg.enabled = true;

    if (!changed.length) {
      return ctx.reply({
        embeds: [
          infoEmbed('الخط التلقائي', cfg.enabled ? 'مفعّل' : 'معطّل', [
            { name: 'الرومات', value: (cfg.channelIds || []).map((id) => `<#${id}>`).join(' ') || 'لا يوجد' },
            { name: 'النص', value: cfg.text },
            { name: 'الرياكشن', value: cfg.reaction || 'بدون' },
            { name: 'خط واحد', value: cfg.keepOne ? 'نعم' : 'لا' }
          ])
        ]
      });
    }

    ctx.store.set(g, 'autoLine', cfg);
    return ctx.reply({ embeds: [okEmbed('تم تحديث الخط التلقائي', changed.join('\n'))] });
  }
};

const protectionCommand = {
  name: 'حماية',
  aliases: ['protect', 'protection'],
  description: 'إعداد حماية السيرفر من الحركات الجماعية (باند/طرد/حذف رومات ورتب)',
  options: [
    { name: 'تفعيل', description: 'تشغيل أو إيقاف', type: 'boolean', required: false },
    { name: 'معاقبة', description: 'سحب رتب المخالف تلقائياً عند التجاوز', type: 'boolean', required: false },
    { name: 'نافذة', description: 'النافذة الزمنية بالثواني', type: 'integer', required: false, min: 5, max: 300 },
    { name: 'باند', description: 'حد الباندات في النافذة', type: 'integer', required: false, min: 1, max: 50 },
    { name: 'طرد', description: 'حد الطرد في النافذة', type: 'integer', required: false, min: 1, max: 50 },
    { name: 'حذف_رومات', description: 'حد حذف الرومات', type: 'integer', required: false, min: 1, max: 50 },
    { name: 'حذف_رتب', description: 'حد حذف الرتب', type: 'integer', required: false, min: 1, max: 50 }
  ],
  async run(ctx) {
    const g = ctx.guild.id;
    const cfg = { ...(ctx.store.get(g, 'protection', {}) || {}) };
    cfg.thresholds = { ...(cfg.thresholds || {}) };
    const changed = [];

    if (ctx.options['تفعيل'] !== undefined) {
      cfg.enabled = !!ctx.options['تفعيل'];
      changed.push(`الحالة: ${cfg.enabled ? 'مفعّلة' : 'معطّلة'}`);
    }
    if (ctx.options['معاقبة'] !== undefined) {
      cfg.punish = !!ctx.options['معاقبة'];
      changed.push(`المعاقبة: ${cfg.punish ? 'مفعّلة' : 'معطّلة'}`);
    }
    if (ctx.options['نافذة'] !== undefined) {
      cfg.windowSeconds = Number(ctx.options['نافذة']);
      changed.push(`النافذة: ${cfg.windowSeconds} ثانية`);
    }
    const map = { باند: 'ban', طرد: 'kick', حذف_رومات: 'channelDelete', حذف_رتب: 'roleDelete' };
    for (const [opt, key] of Object.entries(map)) {
      if (ctx.options[opt] !== undefined) {
        cfg.thresholds[key] = Number(ctx.options[opt]);
        changed.push(`${opt}: ${cfg.thresholds[key]}`);
      }
    }

    if (!changed.length) {
      return ctx.reply({
        embeds: [
          infoEmbed('حماية السيرفر', cfg.enabled === false ? 'معطّلة' : 'مفعّلة', [
            { name: 'النافذة', value: `${cfg.windowSeconds || 10} ثانية` },
            { name: 'الحدود', value: Object.entries(cfg.thresholds || {}).map(([k, v]) => `${k}: ${v}`).join(' — ') },
            { name: 'المعاقبة', value: cfg.punish ? 'مفعّلة' : 'معطّلة' }
          ])
        ]
      });
    }

    ctx.store.set(g, 'protection', cfg);
    return ctx.reply({ embeds: [okEmbed('تم تحديث الحماية', changed.join('\n'))] });
  }
};

module.exports = { lineCommand, protectionCommand };
