'use strict';

const { okEmbed, errorEmbed, infoEmbed } = require('./context');
const { normalizeEmoji, emojiNameOnly } = require('../features/autoReaction');

function describe(entry) {
  if (!entry || !entry.emoji) return 'مش مظبوط';
  const emoji = entry.react || entry.emoji;
  return `${emoji} — ${entry.enabled === false ? 'موقوف' : 'شغال'}`;
}

function channelName(ctx, id) {
  const found = ctx.guild.channels && ctx.guild.channels.cache ? ctx.guild.channels.cache.get(id) : null;
  return found ? `#${found.name}` : `<#${id}>`;
}

const reactionCommand = {
  name: 'رياكشن',
  aliases: ['تفاعل', 'رياكشنات', 'react', 'autoreact'],
  description: 'رياكشن تلقائي: البوت يحط إيموجي على كل رسالة جديدة في روم تحدده',
  options: [
    { name: 'روم', description: 'الروم المطلوب', type: 'channel', required: false },
    { name: 'ايموجي', description: 'إيموجي عادي أو مخصص مثل <:name:id> أو :name:', type: 'string', required: false },
    { name: 'تفعيل', description: 'تشغيل أو إيقاف الرياكشن في الروم', type: 'boolean', required: false },
    { name: 'بوتات', description: 'يتفاعل مع رسائل البوتات كمان (الافتراضي: لا)', type: 'boolean', required: false }
  ],
  async run(ctx) {
    const g = ctx.guild.id;
    const cfg = { ...(ctx.store.get(g, 'autoReaction', {}) || {}) };
    cfg.channels = { ...(cfg.channels || {}) };

    const channel = ctx.options['روم'];
    const rawEmoji = ctx.options['ايموجي'];
    const enable = ctx.options['تفعيل'];
    const bots = ctx.options['بوتات'];
    const changed = [];

    if (bots !== undefined) {
      cfg.ignoreBots = !bots;
      changed.push(`رسائل البوتات: ${cfg.ignoreBots ? 'متجاهلة' : 'متفاعل معها'}`);
    }

    let resolved = rawEmoji;
    if (typeof rawEmoji === 'string') {
      const name = emojiNameOnly(rawEmoji);
      if (name) {
        const found =
          ctx.guild.emojis && ctx.guild.emojis.cache ? ctx.guild.emojis.cache.find((e) => e.name === name) : null;
        if (!found) {
          return ctx.reply({
            embeds: [errorEmbed(`ما لقيت إيموجي باسم \`${name}\` في السيرفر.\nجرّب الإيموجي نفسه، أو \`<:${name}:ID>\`.`)],
            allowedMentions: { parse: [] }
          });
        }
        resolved = found.toString();
      }
    }

    if (resolved !== undefined && !channel) {
      return ctx.reply({
        embeds: [errorEmbed('حدد الروم كمان.\nمثال: `/رياكشن روم:#الروم ايموجي:🔥` أو `!رياكشن #الروم 🔥`')],
        allowedMentions: { parse: [] }
      });
    }

    if (channel && resolved !== undefined) {
      const emoji = normalizeEmoji(resolved);
      if (!emoji) {
        return ctx.reply({ embeds: [errorEmbed('الإيموجي غير صالح.')], allowedMentions: { parse: [] } });
      }
      const existing = cfg.channels[channel.id] || {};
      cfg.channels[channel.id] = {
        ...existing,
        emoji: emoji.key,
        react: emoji.react,
        custom: Boolean(emoji.custom),
        enabled: true,
        updatedAt: Date.now()
      };
      changed.push(`<#${channel.id}>: ${emoji.react}`);
    }

    if (channel && resolved === undefined && enable !== undefined) {
      const existing = cfg.channels[channel.id];
      if (!existing || !existing.emoji) {
        return ctx.reply({
          embeds: [errorEmbed(`<#${channel.id}> مش مظبوط على إيموجي لسه.\nحدده الأول: \`/رياكشن روم:#${channel.name} ايموجي:🔥\``)],
          allowedMentions: { parse: [] }
        });
      }
      cfg.channels[channel.id] = { ...existing, enabled: Boolean(enable) };
      changed.push(`<#${channel.id}>: ${enable ? 'شغال' : 'موقوف'}`);
    }

    if (changed.length) {
      ctx.store.set(g, 'autoReaction', cfg);
      return ctx.reply({ embeds: [okEmbed('تم تحديث الرياكشن التلقائي', changed.join('\n'))], allowedMentions: { parse: [] } });
    }

    // عرض روم واحد
    if (channel) {
      const entry = cfg.channels[channel.id];
      return ctx.reply({
        embeds: [
          infoEmbed(`الرياكشن التلقائي — ${channel.name}`, describe(entry), [
            { name: 'الإيموجي', value: entry && entry.emoji ? entry.react || entry.emoji : 'لا يوجد' },
            { name: 'الحالة', value: entry && entry.enabled === false ? 'موقوف' : entry ? 'شغال' : 'مش مظبوط' }
          ])
        ],
        allowedMentions: { parse: [] }
      });
    }

    // القائمة الكاملة
    const entries = Object.entries(cfg.channels);
    if (!entries.length) {
      return ctx.reply({
        embeds: [
          infoEmbed('الرياكشن التلقائي', 'مفيش أي روم مظبوط لسه.', [
            { name: 'طريقة الإضافة', value: '`/رياكشن روم:#الروم ايموجي:🔥`\nأو بالبادئة: `!رياكشن #الروم 🔥`' }
          ])
        ],
        allowedMentions: { parse: [] }
      });
    }

    const fields = entries.slice(0, 24).map(([id, entry]) => ({ name: channelName(ctx, id), value: describe(entry), inline: true }));
    fields.push({ name: 'رسائل البوتات', value: cfg.ignoreBots === false ? 'متفاعل معها' : 'متجاهلة', inline: false });
    return ctx.reply({
      embeds: [infoEmbed('الرياكشن التلقائي', `${entries.length} روم مظبوط — بيشتغل تلقائيًا على كل رسالة جديدة`, fields)],
      allowedMentions: { parse: [] }
    });
  }
};

module.exports = { reactionCommand, describe };
