'use strict';

const { okEmbed, errorEmbed, infoEmbed } = require('./context');

const filterCommand = {
  name: 'فلتر',
  aliases: ['filter', 'كشف'],
  description: 'إعداد فلتر الانضمام (كشف الحسابات): عمر الحساب، الصورة، الإجراء، رتب التجاوز',
  options: [
    { name: 'تفعيل', description: 'تشغيل أو إيقاف الفلتر', type: 'boolean', required: false },
    { name: 'اقل_عمر', description: 'أقل عمر للحساب بالأيام (افتراضي 7)', type: 'integer', required: false, min: 0, max: 365 },
    { name: 'صورة_شخصية', description: 'اشتراط وجود صورة شخصية', type: 'boolean', required: false },
    { name: 'الإجراء', description: 'اللي يحصل لمن ينطبق عليه الفلتر', type: 'string', required: false, choices: () => [
      { name: 'تسجيل فقط (log)', value: 'log' },
      { name: 'طرد فوري', value: 'kick' }
    ] },
    { name: 'رتبة_تجاوز', description: 'رتبة تتخطى بوابة التحقق', type: 'role', required: false },
    { name: 'مستثنى', description: 'عضو يتخطى البوابة', type: 'user', required: false },
    { name: 'مسح_التجاوز', description: 'مسح كل رتب وأعضاء التجاوز', type: 'boolean', required: false }
  ],
  async run(ctx) {
    const g = ctx.guild.id;
    const cfg = { ...(ctx.store.get(g, 'joinFilter', {}) || {}) };
    const changed = [];

    if (ctx.options['تفعيل'] !== undefined) {
      cfg.enabled = !!ctx.options['تفعيل'];
      changed.push(`التفعيل: ${cfg.enabled ? 'مفعّل' : 'معطّل'}`);
    }
    if (ctx.options['اقل_عمر'] !== undefined) {
      cfg.minAccountAgeDays = Number(ctx.options['اقل_عمر']);
      changed.push(`أقل عمر: ${cfg.minAccountAgeDays} يوم`);
    }
    if (ctx.options['صورة_شخصية'] !== undefined) {
      cfg.requireAvatar = !!ctx.options['صورة_شخصية'];
      changed.push(`صورة شخصية: ${cfg.requireAvatar ? 'مطلوبة' : 'غير مطلوبة'}`);
    }
    if (ctx.options['الإجراء'] !== undefined) {
      cfg.action = ctx.options['الإجراء'] === 'kick' ? 'kick' : 'log';
      changed.push(`الإجراء: ${cfg.action === 'kick' ? 'طرد' : 'تسجيل فقط'}`);
    }
    if (ctx.options['رتبة_تجاوز']) {
      const role = ctx.options['رتبة_تجاوز'];
      cfg.bypassRoleIds = Array.from(new Set([...(cfg.bypassRoleIds || []), role.id]));
      changed.push(`رتبة تجاوز: <@&${role.id}>`);
    }
    if (ctx.options['مستثنى']) {
      const user = ctx.options['مستثنى'];
      cfg.whitelistUserIds = Array.from(new Set([...(cfg.whitelistUserIds || []), user.id]));
      changed.push(`مستثنى: <@${user.id}>`);
    }
    if (ctx.options['مسح_التجاوز']) {
      cfg.bypassRoleIds = [];
      cfg.whitelistUserIds = [];
      changed.push('تم مسح كل التجاوزات');
    }

    if (!changed.length) {
      return ctx.reply({
        embeds: [
          infoEmbed('فلتر الانضمام', cfg.enabled ? 'مفعّل' : 'معطّل', [
            { name: 'أقل عمر', value: `${cfg.minAccountAgeDays} يوم` },
            { name: 'صورة شخصية', value: cfg.requireAvatar ? 'مطلوبة' : 'غير مطلوبة' },
            { name: 'الإجراء', value: cfg.action === 'kick' ? 'طرد' : 'تسجيل فقط' },
            { name: 'رتب تجاوز', value: (cfg.bypassRoleIds || []).map((id) => `<@&${id}>`).join(' ') || 'لا يوجد' },
            { name: 'مستثنون', value: (cfg.whitelistUserIds || []).map((id) => `<@${id}>`).join(' ') || 'لا يوجد' }
          ])
        ]
      });
    }

    ctx.store.set(g, 'joinFilter', cfg);
    return ctx.reply({ embeds: [okEmbed('تم تحديث فلتر الانضمام', changed.join('\n'))] });
  }
};

module.exports = { filterCommand, errorEmbed };
