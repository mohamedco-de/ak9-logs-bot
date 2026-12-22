'use strict';

const { REST, Routes } = require('discord.js');
const config = require('../config');
const { allCommands } = require('./index');
const { buildAll } = require('./registry');

async function deploy() {
  if (!config.token) throw new Error('DISCORD_TOKEN غير موجود في .env');
  if (!config.clientId) throw new Error('CLIENT_ID غير موجود في .env');

  const body = buildAll(allCommands());
  const rest = new REST({ version: '10' }).setToken(config.token);

  if (config.guildId) {
    await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), { body });
    console.log(`تم تسجيل ${body.length} أمر على السيرفر ${config.guildId}`);
  } else {
    await rest.put(Routes.applicationCommands(config.clientId), { body });
    console.log(`تم تسجيل ${body.length} أمر عام (قد يأخذ وقت لحد ما تنتشر)`);
  }
  return body.length;
}

if (require.main === module) {
  deploy().catch((err) => {
    console.error('فشل تسجيل الأوامر:', err.message);
    process.exit(1);
  });
}

async function deployToGuild(guildId) {
  if (!config.token) throw new Error('DISCORD_TOKEN غير موجود في .env');
  if (!config.clientId) throw new Error('CLIENT_ID غير موجود في .env');
  if (!guildId) throw new Error('guildId مطلوب');

  const body = buildAll(allCommands());
  const rest = new REST({ version: '10' }).setToken(config.token);
  await rest.put(Routes.applicationGuildCommands(config.clientId, guildId), { body });
  return body.length;
}

// مسح الأوامر العامة عشان ما تظهرش مكررة مع أوامر السيرفر
async function clearGlobalCommands() {
  if (!config.token) throw new Error('DISCORD_TOKEN غير موجود في .env');
  if (!config.clientId) throw new Error('CLIENT_ID غير موجود في .env');
  const rest = new REST({ version: '10' }).setToken(config.token);
  await rest.put(Routes.applicationCommands(config.clientId), { body: [] });
  return 0;
}

module.exports = { deploy, deployToGuild, clearGlobalCommands };
