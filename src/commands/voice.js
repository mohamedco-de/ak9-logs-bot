'use strict';

const { okEmbed, errorEmbed, infoEmbed } = require('./context');

const PERMS_HINT =
  'المطلوب للبوت في الروم الصوتي: **View Channel** + **Connect**. و**Speak** لو عايزه يبان غير مكتوم (الكود بيدخله self-deaf).';

const READY = 'ready';

const voiceCommand = {
  name: 'صوت',
  aliases: ['voice', '24/7', 'روم_صوتي'],
  description: 'تشغيل البوت في روم صوتي 24/7 (يرجع لوحده لو طلع أو البوت اترستارت)',
  options: [
    { name: 'روم', description: 'الروم الصوتي اللي يفضل فيه البوت', type: 'channel', required: false },
    { name: 'تفعيل', description: 'تشغيل أو إيقاف', type: 'boolean', required: false }
  ],
  async run(ctx) {
    const g = ctx.guild.id;
    const cfg = { ...(ctx.store.get(g, 'voice247', {}) || {}) };
    const channel = ctx.options['روم'];
    const enable = ctx.options['تفعيل'];
    const manager = ctx.voice247;

    // محاولة دخول حقيقية: ما نعلنش نجاح غير لما الاتصال يبقى جاهز فعلًا
    const tryJoin = async (channelId) => {
      if (!manager) {
        return { ok: false, reason: 'وحدة الصوت مش محمّلة في البوت (خطأ برمجي).' };
      }
      try {
        await manager.join(ctx.guild, channelId);
      } catch (err) {
        return { ok: false, reason: err && err.message ? err.message : String(err) };
      }
      const status = typeof manager.status === 'function' ? manager.status(g) : null;
      const live = typeof manager.currentChannel === 'function' ? manager.currentChannel(g) : null;
      if (status === READY && live === channelId) return { ok: true, status, channelId: live };
      return { ok: false, reason: `الاتصال ما بقاش جاهز (الحالة: ${status || 'غير معروفة'}).`, status };
    };

    const failReply = (channelId, reason) => {
      // ما نسيبش البوت يحاول للأبد لو السبب صلاحية — نوقف الإعداد لحد ما يتظبط
      cfg.channelId = channelId;
      cfg.enabled = false;
      cfg.lastError = String(reason).slice(0, 300);
      ctx.store.set(g, 'voice247', cfg);
      return ctx.reply({
        embeds: [
          errorEmbed(
            `البوت **مش دخل** الروم <#${channelId}>.\nالسبب: ${reason}\n\n${PERMS_HINT}\n\nلما تظبط الحاجة دي شغّله تاني: \`/صوت روم:#الروم\``
          )
        ]
      });
    };

    if (channel) {
      if (channel.type !== 2) {
        return ctx.reply({ embeds: [errorEmbed('ده مش روم صوتي. اختار روم صوتي من القائمة.')] });
      }
      const result = await tryJoin(channel.id);
      if (!result.ok) return failReply(channel.id, result.reason);
      cfg.channelId = channel.id;
      cfg.enabled = true;
      delete cfg.lastError;
      ctx.store.set(g, 'voice247', cfg);
      return ctx.reply({
        embeds: [okEmbed('البوت دخل الروم الصوتي', `<#${channel.id}>\nهيفضل فيه، وهيرجع لوحده لو طلع أو البوت اترستارت.`)]
      });
    }

    if (enable !== undefined) {
      if (enable) {
        if (!cfg.channelId) {
          return ctx.reply({ embeds: [errorEmbed('مفيش روم صوتي محفوظ.\nحدده الأول: `/صوت روم:#الروم`')] });
        }
        const result = await tryJoin(cfg.channelId);
        if (!result.ok) return failReply(cfg.channelId, result.reason);
        cfg.enabled = true;
        delete cfg.lastError;
        ctx.store.set(g, 'voice247', cfg);
        return ctx.reply({ embeds: [okEmbed('البوت رجع للروم الصوتي', `<#${cfg.channelId}>`)] });
      }
      cfg.enabled = false;
      ctx.store.set(g, 'voice247', cfg);
      if (manager) await manager.leave(g);
      return ctx.reply({
        embeds: [okEmbed('تم إيقاف الروم الصوتي 24/7', 'البوت طلع من الروم ومش هيرجع لوحده. الإعداد محفوظ.')]
      });
    }

    const connected = manager && typeof manager.currentChannel === 'function' ? manager.currentChannel(g) : null;
    const liveStatus = manager && typeof manager.status === 'function' ? manager.status(g) : null;
    const state = cfg.enabled === false ? 'موقوف' : cfg.channelId ? 'مفعّل' : 'مش مظبوط';
    const fields = [
      { name: 'الروم', value: cfg.channelId ? `<#${cfg.channelId}>` : 'لا يوجد' },
      { name: 'متصل دلوقتي', value: connected ? `<#${connected}>` : 'لا' },
      { name: 'حالة الاتصال', value: liveStatus || 'لا يوجد اتصال' }
    ];
    if (cfg.lastError) fields.push({ name: 'آخر خطأ', value: String(cfg.lastError).slice(0, 300) });
    fields.push({ name: 'الصلاحيات', value: PERMS_HINT });
    return ctx.reply({ embeds: [infoEmbed('الروم الصوتي 24/7', state, fields)] });
  }
};

module.exports = { voiceCommand, PERMS_HINT };
