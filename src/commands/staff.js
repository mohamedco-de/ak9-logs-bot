'use strict';

const { okEmbed, errorEmbed, infoEmbed } = require('./context');
const { checkOut, attendanceList, voiceTop } = require('../staff/embeds');

const followCommand = {
  name: 'متابعة',
  aliases: ['follow', 'الحضور'],
  description: 'إعداد لوق متابعة الإدارة: رتبة، رومات، ومدة الخمول قبل الخروج التلقائي',
  options: [
    { name: 'رتبة', description: 'رتبة الإدارة المتابَعة', type: 'role', required: false },
    { name: 'روم', description: 'روم يتسجل فيه دخول الإداري', type: 'channel', required: false },
    { name: 'وقت_الخمول', description: 'دقائق عدم النشاط قبل تسجيل الخروج التلقائي', type: 'integer', required: false, min: 1, max: 1440 },
    { name: 'مسح', description: 'مسح كل الرتب والرومات المسجلة', type: 'boolean', required: false }
  ],
  async run(ctx) {
    const g = ctx.guild.id;
    const cfg = { ...(ctx.store.get(g, 'staff', {}) || {}) };
    const changed = [];

    if (ctx.options['مسح']) {
      cfg.roleIds = [];
      cfg.channelIds = [];
      changed.push('تم مسح الرتب والرومات');
    }
    if (ctx.options['رتبة']) {
      const role = ctx.options['رتبة'];
      cfg.roleIds = Array.from(new Set([...(cfg.roleIds || []), role.id]));
      changed.push(`رتبة: <@&${role.id}>`);
    }
    if (ctx.options['روم']) {
      const channel = ctx.options['روم'];
      cfg.channelIds = Array.from(new Set([...(cfg.channelIds || []), channel.id]));
      changed.push(`روم: <#${channel.id}>`);
    }
    if (ctx.options['وقت_الخمول'] !== undefined) {
      cfg.inactivityMinutes = Number(ctx.options['وقت_الخمول']);
      changed.push(`الخمول: ${cfg.inactivityMinutes} دقيقة`);
    }

    if (!changed.length) {
      return ctx.reply({
        embeds: [
          infoEmbed('لوق متابعة الإدارة', 'الإعداد الحالي', [
            { name: 'الرتب', value: (cfg.roleIds || []).map((id) => `<@&${id}>`).join(' ') || 'لا يوجد' },
            { name: 'الرومات', value: (cfg.channelIds || []).map((id) => `<#${id}>`).join(' ') || 'لا يوجد' },
            { name: 'مدة الخمول', value: `${cfg.inactivityMinutes || 15} دقيقة` },
            { name: 'روم اللوق', value: ctx.store.get(g, 'logs.channels.staffFollow') ? `<#${ctx.store.get(g, 'logs.channels.staffFollow')}>` : 'غير محدد — استخدم /لوق' }
          ])
        ]
      });
    }

    ctx.store.set(g, 'staff', cfg);
    return ctx.reply({ embeds: [okEmbed('تم تحديث متابعة الإدارة', changed.join('\n'))] });
  }
};

const hiringCommand = {
  name: 'توظيف',
  aliases: ['hiring'],
  description: 'رتب تعتبر "تعيين في الإدارة" وتتسجل في لوق التوظيف',
  options: [
    { name: 'رتبة', description: 'رتبة التوظيف', type: 'role', required: false },
    { name: 'مسح', description: 'مسح كل رتب التوظيف', type: 'boolean', required: false }
  ],
  async run(ctx) {
    const g = ctx.guild.id;
    let roles = [...((ctx.store.get(g, 'hiring.roleIds', []) || []))];
    if (ctx.options['مسح']) roles = [];
    if (ctx.options['رتبة']) roles = Array.from(new Set([...roles, ctx.options['رتبة'].id]));
    ctx.store.set(g, 'hiring.roleIds', roles);
    return ctx.reply({
      embeds: [okEmbed('رتب التوظيف', roles.length ? roles.map((id) => `<@&${id}>`).join(' ') : 'لا يوجد')]
    });
  }
};

const adminRolesCommand = {
  name: 'رتب_ادارية',
  aliases: ['adminroles'],
  description: 'رتب تعتبر إدارية وتتسجل في لوق "منح رتب ادارية"',
  options: [
    { name: 'رتبة', description: 'الرتبة الإدارية', type: 'role', required: false },
    { name: 'مسح', description: 'مسح كل الرتب الإدارية', type: 'boolean', required: false }
  ],
  async run(ctx) {
    const g = ctx.guild.id;
    let roles = [...((ctx.store.get(g, 'adminRoles', []) || []))];
    if (ctx.options['مسح']) roles = [];
    if (ctx.options['رتبة']) roles = Array.from(new Set([...roles, ctx.options['رتبة'].id]));
    ctx.store.set(g, 'adminRoles', roles);
    return ctx.reply({
      embeds: [okEmbed('الرتب الإدارية', roles.length ? roles.map((id) => `<@&${id}>`).join(' ') : 'لا يوجد')]
    });
  }
};

async function staffMemberIds(guild, store) {
  const staffRoles = store.get(guild.id, 'staff.roleIds', []) || [];
  const adminRoles = store.get(guild.id, 'adminRoles', []) || [];
  const roles = Array.from(new Set([...staffRoles, ...adminRoles]));
  if (!roles.length) return null;
  const members = await guild.members.fetch();
  const ids = new Set();
  for (const member of members.values()) {
    if (member.user.bot) continue;
    if (roles.some((id) => member.roles.cache.has(id))) ids.add(member.id);
  }
  return ids;
}

const adminsCommand = {
  name: 'اداريين',
  aliases: ['admins', 'النشاط'],
  description: 'آخر 10 إداريين نشاطهم بالصوت (ساعات الحضور في القنوات الصوتية)',
  options: [{ name: 'العدد', description: 'عدد الإداريين (افتراضي 10)', type: 'integer', required: false, min: 1, max: 25 }],
  async run(ctx) {
    const limit = Number(ctx.options['العدد'] || 10);
    const userIds = await staffMemberIds(ctx.guild, ctx.store);
    const entries = ctx.voice.top(ctx.guild.id, {
      limit,
      userIds,
      memberName: (id) => {
        const member = ctx.guild.members.cache.get(id);
        return member ? member.displayName : null;
      }
    });
    return ctx.reply({
      embeds: [voiceTop({ entries, limit, roleLabel: userIds ? 'الإداريين' : 'الأعضاء' })]
    });
  }
};

const resetCommand = {
  name: 'تصفير',
  aliases: ['reset'],
  description: 'تصفير ساعات النشاط الصوتي (الكل أو عضو واحد)',
  options: [{ name: 'عضو', description: 'عضو واحد فقط', type: 'user', required: false }],
  async run(ctx) {
    const member = ctx.options['عضو'];
    if (member) {
      ctx.voice.reset(ctx.guild.id, member.id);
      return ctx.reply({ embeds: [okEmbed('تم التصفير', `تم تصفير ساعات <@${member.id}>.`)] });
    }
    ctx.voice.reset(ctx.guild.id, null);
    return ctx.reply({ embeds: [okEmbed('تم التصفير', 'تم تصفير ساعات كل الأعضاء في هذا السيرفر.')] });
  }
};

const attendanceCommand = {
  name: 'حضور',
  aliases: ['attendance'],
  description: 'عرض الإداريين المسجّلين حضور حالياً',
  options: [],
  async run(ctx) {
    const entries = ctx.staff.openSessions(ctx.guild.id);
    return ctx.reply({ embeds: [attendanceList({ entries })] });
  }
};

const checkoutCommand = {
  name: 'خروج',
  aliases: ['checkout'],
  description: 'تسجيل خروج إداري يدوياً من الحضور',
  options: [{ name: 'عضو', description: 'العضو', type: 'user', required: true }],
  async run(ctx) {
    const member = ctx.options['عضو'];
    const result = await ctx.staff.checkOut(ctx.guild.id, member.id, { automatic: false });
    if (result.action === 'none') return ctx.reply({ embeds: [errorEmbed(`<@${member.id}> ما عنده حضور مسجّل.`)] });
    return ctx.reply({ embeds: [okEmbed('تم تسجيل الخروج', `<@${member.id}> — المدة: ${Math.floor(result.durationMs / 60000)} دقيقة`)] });
  }
};

module.exports = { followCommand, hiringCommand, adminRolesCommand, adminsCommand, resetCommand, attendanceCommand, checkoutCommand, staffMemberIds, checkOut };
