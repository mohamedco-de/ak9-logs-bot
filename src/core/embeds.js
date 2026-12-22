'use strict';

const { EmbedBuilder } = require('discord.js');

const MAX_FIELD = 1024;

function clip(text, max) {
  const s = String(text == null ? '' : text);
  if (!max || s.length <= max) return s;
  return s.slice(0, Math.max(0, max - 1)) + '…';
}

// طابع زمني بصيغة ديسكورد (يظهر بلغة العضو وتوقيته)
function ts(timeMs = Date.now()) {
  return `<t:${Math.floor(timeMs / 1000)}:f>`;
}

function rel(timeMs = Date.now()) {
  return `<t:${Math.floor(timeMs / 1000)}:R>`;
}

// تذييل اللوق: "الوقت | التسمية" — نفس شكل الصور
function footer(label, timeMs = Date.now()) {
  return `${ts(timeMs)} | ${label}`;
}

function safeUrl(url) {
  if (!url || typeof url !== 'string') return undefined;
  return /^https?:\/\//i.test(url) ? url : undefined;
}

/**
 * يبني إيمبد لوق موحّد الشكل.
 * author: {name, iconURL} — يظهر فوق العنوان (اسم العضو)
 * fields: [{name, value, inline}]
 */
function buildEmbed(spec = {}) {
  const embed = new EmbedBuilder();
  if (spec.color !== undefined) embed.setColor(spec.color);
  if (spec.author && spec.author.name) {
    embed.setAuthor({ name: clip(spec.author.name, 256), iconURL: safeUrl(spec.author.iconURL) });
  }
  if (spec.title) embed.setTitle(clip(spec.title, 256));
  if (spec.description) embed.setDescription(clip(spec.description, 4096));
  if (Array.isArray(spec.fields)) {
    const clean = spec.fields
      .filter((f) => f && f.name && f.value !== undefined && f.value !== null && String(f.value).length > 0)
      .slice(0, 25)
      .map((f) => ({ name: clip(f.name, 256), value: clip(f.value, MAX_FIELD), inline: !!f.inline }));
    if (clean.length) embed.addFields(clean);
  }
  const thumb = safeUrl(spec.thumbnail);
  if (thumb) embed.setThumbnail(thumb);
  const img = safeUrl(spec.image);
  if (img) embed.setImage(img);
  if (spec.footerText) embed.setFooter({ text: clip(spec.footerText, 2048) });
  if (spec.timestamp) embed.setTimestamp(spec.timestamp === true ? new Date() : new Date(spec.timestamp));
  return embed;
}

module.exports = { buildEmbed, footer, ts, rel, clip };
