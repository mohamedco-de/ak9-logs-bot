'use strict';

const { EmbedBuilder } = require('discord.js');
const { COLORS } = require('../core/colors');

function okEmbed(title, description, fields = []) {
  return new EmbedBuilder().setColor(COLORS.success).setTitle(title).setDescription(description).addFields(fields.filter((f) => f && f.name));
}

function infoEmbed(title, description, fields = []) {
  return new EmbedBuilder().setColor(COLORS.info).setTitle(title).setDescription(description).addFields(fields.filter((f) => f && f.name));
}

function errorEmbed(description) {
  return new EmbedBuilder().setColor(COLORS.danger).setTitle('⚠️ خطأ').setDescription(description);
}

module.exports = { okEmbed, infoEmbed, errorEmbed };
