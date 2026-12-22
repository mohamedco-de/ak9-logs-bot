'use strict';

const { COLORS } = require('../core/colors');
const { footer } = require('../core/embeds');
const { formatDuration, shortDuration } = require('../core/format');

function checkIn({ userId, now = Date.now() }) {
  return {
    color: COLORS.success,
    title: '🟢 تسجيل دخول',
    description: `سجّل <@${userId}> دخوله في تسجيل الحضور الادارة.`,
    footerText: footer('الحضور', now)
  };
}

function checkOut({ userId, durationMs = 0, automatic = true, now = Date.now() }) {
  return {
    color: COLORS.warn,
    title: automatic ? '⏰ تسجيل خروج تلقائي' : '🔴 تسجيل خروج',
    description: automatic
      ? `تم تسجيل خروج <@${userId}> تلقائياً من تسجيل الحضور الادارة بسبب عدم النشاط.`
      : `تم تسجيل خروج <@${userId}> من تسجيل الحضور الادارة.`,
    fields: durationMs ? [{ name: 'مدة الحضور', value: formatDuration(durationMs) }] : [],
    footerText: footer('الحضور', now)
  };
}

function attendanceList({ entries, now = Date.now() }) {
  const fields = entries.length
    ? entries.slice(0, 25).map((e) => ({
        name: `<@${e.userId}>`,
        value: `دخل: <t:${Math.floor(e.since / 1000)}:t> — منذ ${formatDuration(now - e.since)}`,
        inline: false
      }))
    : [{ name: 'لا أحد', value: 'ما فيه إداري مسجّل حضور حالياً.' }];
  return {
    color: COLORS.info,
    title: '📋 الحضور الحالي',
    description: `عدد المسجلين: ${entries.length}`,
    fields,
    footerText: footer('الحضور', now)
  };
}

function voiceTop({ entries, roleLabel = 'الإداريين', limit = 10, now = Date.now() }) {
  const fields = entries.length
    ? entries.slice(0, limit).map((e, i) => ({
        name: `${i + 1}. ${e.name || e.userId}`,
        value: `<@${e.userId}>\n${shortDuration(e.seconds)}${e.inVoice ? ' — داخل الصوت الآن' : ''}`,
        inline: false
      }))
    : [{ name: 'لا يوجد نشاط', value: 'ما فيه ساعات صوت مسجلة لسه.' }];
  return {
    color: COLORS.purple,
    title: `🎙️ آخر ${limit} ${roleLabel} نشاطاً بالصوت`,
    description: 'الترتيب حسب ساعات الحضور في القنوات الصوتية (وليس الكتابة).',
    fields,
    footerText: footer('النشاط الصوتي', now)
  };
}

module.exports = { checkIn, checkOut, attendanceList, voiceTop };
