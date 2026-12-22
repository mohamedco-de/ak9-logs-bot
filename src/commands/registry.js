'use strict';

const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');

function choiceList(opt) {
  const raw = typeof opt.choices === 'function' ? opt.choices() : opt.choices;
  if (!raw) return null;
  return raw.slice(0, 25).map((c) => ({ name: String(c.name).slice(0, 100), value: c.value }));
}

function addOption(builder, opt) {
  const desc = String(opt.description || opt.name).slice(0, 100);
  const required = !!opt.required;
  switch (opt.type) {
    case 'integer':
      builder.addIntegerOption((o) => {
        o.setName(opt.name).setDescription(desc).setRequired(required);
        if (opt.min !== undefined) o.setMinValue(opt.min);
        if (opt.max !== undefined) o.setMaxValue(opt.max);
        return o;
      });
      break;
    case 'boolean':
      builder.addBooleanOption((o) => o.setName(opt.name).setDescription(desc).setRequired(required));
      break;
    case 'user':
      builder.addUserOption((o) => o.setName(opt.name).setDescription(desc).setRequired(required));
      break;
    case 'channel':
      builder.addChannelOption((o) => {
        o.setName(opt.name).setDescription(desc).setRequired(required);
        o.addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildVoice);
        return o;
      });
      break;
    case 'role':
      builder.addRoleOption((o) => o.setName(opt.name).setDescription(desc).setRequired(required));
      break;
    default: {
      const choices = choiceList(opt);
      builder.addStringOption((o) => {
        o.setName(opt.name).setDescription(desc).setRequired(required);
        if (choices && choices.length) o.addChoices(...choices);
        return o;
      });
    }
  }
}

// يحوّل تعريف الأمر لإعداد سلاش الرسمي عشان نضمن إنه صالح 100%
function toSlashData(command) {
  const builder = new SlashCommandBuilder().setName(command.name).setDescription(String(command.description).slice(0, 100));
  if (command.admin !== false) builder.setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);
  builder.setDMPermission(false);
  for (const opt of command.options || []) addOption(builder, opt);
  return builder.toJSON();
}

function buildAll(commands) {
  return commands.map(toSlashData);
}

function findCommand(commands, name) {
  const needle = String(name || '').toLowerCase();
  return (
    commands.find((c) => c.name.toLowerCase() === needle) ||
    commands.find((c) => (c.aliases || []).some((a) => a.toLowerCase() === needle)) ||
    null
  );
}

module.exports = { toSlashData, buildAll, findCommand };
