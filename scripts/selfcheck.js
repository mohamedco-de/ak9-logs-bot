'use strict';

// فحص ذاتي بدون توكن وبدون اتصال بديسكورد:
// يتأكد إن الأوامر تتسجل، وكل الأنواع مربوطة، والبوت يتبني بكل المكونات.
process.env.DATA_DIR = process.env.DATA_DIR || '/tmp/ak9-selfcheck';

const assert = require('assert');
const { allCommands } = require('../src/commands');
const { buildAll } = require('../src/commands/registry');
const { LOG_TYPES } = require('../src/logs/types');
const { createBot } = require('../src/index');
const { buildEmbed } = require('../src/core/embeds');
const joinFilter = require('../src/security/joinFilter');

function main() {
  const commands = allCommands();
  const slash = buildAll(commands);
  assert.strictEqual(slash.length, commands.length);
  console.log(`✅ الأوامر: ${commands.length} (سلاش + بادئة)`);

  const names = LOG_TYPES.map((t) => t.name);
  assert.strictEqual(new Set(names).size, names.length);
  console.log(`✅ أنواع اللوقات: ${LOG_TYPES.length} روم، كلها بأسماء فريدة`);

  const bot = createBot();
  assert.ok(bot.client);
  assert.ok(bot.router);
  assert.ok(bot.staff);
  assert.ok(bot.voice);
  assert.ok(bot.autoLine);
  assert.ok(bot.protection);
  console.log(`✅ البوت يتبني: ${Object.keys(bot.client._events || {}).length} حدث مربوط`);

  const embed = buildEmbed(
    joinFilter.buildFilterMatch({
      member: { id: '1', user: { id: '1', username: 'test', createdTimestamp: Date.now(), displayAvatarURL: () => null }, joinedTimestamp: Date.now() },
      result: { filters: ['بدون صورة شخصية'], action: 'log' }
    })
  ).toJSON();
  assert.strictEqual(embed.title, '🚩 انطبق فلتر الانضمام');
  console.log('✅ نموذج إيمبد كشف الحسابات يتبني صح');
  console.log('كل الفحوصات نجحت.');
}

main();
