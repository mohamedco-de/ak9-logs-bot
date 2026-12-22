'use strict';

const { infoEmbed } = require('./context');

function buildHelpEmbed(commands, prefix) {
  const fields = commands.map((c) => ({
    name: `\`${prefix}${c.name}\``,
    value: c.description,
    inline: false
  }));
  return infoEmbed(
    'أوامر البوت',
    `كل الأوامر تشتغل سلاش \`/\` وكمان بالبادئة \`${prefix}\`.\nمثال: \`${prefix}لوق\` أو \`/لوق\`.`,
    fields
  );
}

function makeHelpCommand(commands) {
  return {
    name: 'مساعدة',
    aliases: ['help', 'اوامر', 'أوامر'],
    description: 'عرض كل أوامر البوت',
    options: [],
    async run(ctx) {
      return ctx.reply({ embeds: [buildHelpEmbed(commands.filter((c) => c.name !== 'مساعدة'), ctx.prefix)] });
    }
  };
}

module.exports = { buildHelpEmbed, makeHelpCommand };
