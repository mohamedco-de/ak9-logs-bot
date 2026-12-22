'use strict';

const { COLORS } = require('../core/colors');

/**
 * كل أنواع اللوقات: مفتاح داخلي + اسم الروم زي ما هو في الصور المرجعية.
 * category: تصنيف إداري داخلي (تستخدمه أوامر العرض).
 * color: لون الإيمبد الافتراضي لهذا النوع.
 */
const LOG_TYPES = [
  // ── الأعضاء ─────────────────────────────────────────────
  { key: 'memberJoin', name: '🏃 || انضمام • عضو', label: 'انضمام عضو', category: 'members', color: COLORS.success },
  { key: 'memberLeave', name: '🏃 || خروج • عضو', label: 'خروج عضو', category: 'members', color: COLORS.warn },
  { key: 'memberBan', name: '⛔ || باند • عضو', label: 'باند عضو', category: 'members', color: COLORS.danger },
  { key: 'memberUnban', name: '⛔ || فك • باند', label: 'فك باند', category: 'members', color: COLORS.success },
  { key: 'memberKick', name: '🚫 || طرد • عضو', label: 'طرد عضو', category: 'members', color: COLORS.danger },
  { key: 'memberTimeout', name: '⚖️ || تايم • اوت', label: 'تايم أوت', category: 'members', color: COLORS.warn },
  { key: 'nameChange', name: '🖊️ || تغير • اسم', label: 'تغير اسم', category: 'members', color: COLORS.info },
  { key: 'accountCheck', name: '🔐 || كشف • حسابات', label: 'كشف حسابات (فلتر الانضمام)', category: 'security', color: COLORS.warn },

  // ── الرتب ───────────────────────────────────────────────
  { key: 'roleAdd', name: '📒 || إعطاء • رتبة', label: 'إعطاء رتبة', category: 'roles', color: COLORS.success },
  { key: 'roleRemove', name: '🗑️ || ازالة • رتبة', label: 'ازالة رتبة', category: 'roles', color: COLORS.warn },
  { key: 'roleCreate', name: '🖍️ || انشاء • رتبة', label: 'انشاء رتبة', category: 'roles', color: COLORS.success },
  { key: 'roleDelete', name: '🗑️ || حذف • رتبة', label: 'حذف رتبة', category: 'roles', color: COLORS.danger },
  { key: 'roleUpdate', name: '✂️ || تعديل • رتبة', label: 'تعديل رتبة', category: 'roles', color: COLORS.info },
  { key: 'dangerousPerms', name: '🔴 || صلاحيات • رتب-خطيرة', label: 'صلاحيات رتب خطيرة', category: 'roles', color: COLORS.danger },
  { key: 'adminRoleGrant', name: '🎖️ || منح • رتب • ادارية', label: 'منح رتب ادارية', category: 'roles', color: COLORS.purple },

  // ── الرسائل ─────────────────────────────────────────────
  { key: 'messageEdit', name: '✏️ || تعديل • رسالة', label: 'تعديل رسالة', category: 'messages', color: COLORS.info },
  { key: 'messageDelete', name: '📄 || حذف • رسالة', label: 'حذف رسالة', category: 'messages', color: COLORS.warn },
  { key: 'bulkDelete', name: '📁 || حذف • رسائل', label: 'حذف رسائل (جماعي)', category: 'messages', color: COLORS.warn },

  // ── الرومات ─────────────────────────────────────────────
  { key: 'channelCreate', name: '📮 || انشاء • روم', label: 'انشاء روم', category: 'channels', color: COLORS.success },
  { key: 'channelDelete', name: '🗑️ || حذف • روم', label: 'حذف روم', category: 'channels', color: COLORS.danger },
  { key: 'channelUpdate', name: '✏️ || تعديل • روم', label: 'تعديل روم', category: 'channels', color: COLORS.info },
  { key: 'channelPerms', name: '🛡️ || صلاحيات • روم', label: 'صلاحيات روم', category: 'channels', color: COLORS.warn },
  { key: 'invites', name: '✉️ || دعوات • السيرفر', label: 'دعوات السيرفر', category: 'channels', color: COLORS.info },

  // ── الصوت ───────────────────────────────────────────────
  { key: 'voiceJoin', name: '🔊 || الانضمام • للصوت', label: 'الانضمام للصوت', category: 'voice', color: COLORS.success },
  { key: 'voiceLeave', name: '🔇 || مغادرة • الصوت', label: 'مغادرة الصوت', category: 'voice', color: COLORS.warn },
  { key: 'voiceMute', name: '🔇 || قطع • الصوت', label: 'قطع الصوت', category: 'voice', color: COLORS.danger },
  { key: 'voiceState', name: '🎙️ || حالة • الصوت', label: 'حالة الصوت', category: 'voice', color: COLORS.info },
  { key: 'voiceSwitch', name: '🔀 || التبديل • الصوتي', label: 'التبديل الصوتي (بث/كاميرا)', category: 'voice', color: COLORS.info },
  { key: 'voiceMove', name: '🔀 || النقل • في • الصوت', label: 'النقل في الصوت', category: 'voice', color: COLORS.info },

  // ── السيرفر ─────────────────────────────────────────────
  { key: 'serverUpdate', name: '🛠️ || تعديل • السيرفر', label: 'تعديل السيرفر', category: 'server', color: COLORS.info },
  { key: 'emojiUpdate', name: '🖍️ || تعديل • الاموجيات', label: 'تعديل الاموجيات', category: 'server', color: COLORS.info },
  { key: 'fileUpdate', name: '📕 || تعديل • الملفات', label: 'تعديل الملفات (ستيكر/ساوندبورد)', category: 'server', color: COLORS.info },
  { key: 'serverProtection', name: '📒 || حماية • السيرفر', label: 'حماية السيرفر', category: 'server', color: COLORS.danger },

  // ── الإدارة ─────────────────────────────────────────────
  { key: 'staffFollow', name: '📋 || لوق • متابعة • الادارة', label: 'لوق متابعة الادارة', category: 'staff', color: COLORS.success },
  { key: 'hiringLog', name: '📋 || لوق • تعين • التوظيف', label: 'لوق تعين التوظيف', category: 'staff', color: COLORS.purple }
];

const BY_KEY = new Map(LOG_TYPES.map((t) => [t.key, t]));

const CATEGORIES = {
  members: 'الأعضاء',
  roles: 'الرتب',
  messages: 'الرسائل',
  channels: 'الرومات',
  voice: 'الصوت',
  server: 'السيرفر',
  staff: 'الإدارة',
  security: 'الحماية'
};

function getType(key) {
  return BY_KEY.get(key) || null;
}

function typeKeys() {
  return LOG_TYPES.map((t) => t.key);
}

function typeChoices() {
  return LOG_TYPES.map((t) => ({ name: t.label, value: t.key }));
}

module.exports = { LOG_TYPES, CATEGORIES, getType, typeKeys, typeChoices };
