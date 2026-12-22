'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { LOG_TYPES, getType, typeChoices, CATEGORIES } = require('../src/logs/types');

const EXPECTED_NAMES = [
  '🏃 || انضمام • عضو',
  '🏃 || خروج • عضو',
  '🔐 || كشف • حسابات',
  '🖍️ || تعديل • الاموجيات',
  '📕 || تعديل • الملفات',
  '🛠️ || تعديل • السيرفر',
  '📒 || حماية • السيرفر',
  '⛔ || باند • عضو',
  '⛔ || فك • باند',
  '🚫 || طرد • عضو',
  '📒 || إعطاء • رتبة',
  '🗑️ || ازالة • رتبة',
  '🔴 || صلاحيات • رتب-خطيرة',
  '🎖️ || منح • رتب • ادارية',
  '📋 || لوق • متابعة • الادارة',
  '📋 || لوق • تعين • التوظيف',
  '✏️ || تعديل • رسالة',
  '📄 || حذف • رسالة',
  '📁 || حذف • رسائل',
  '📮 || انشاء • روم',
  '✏️ || تعديل • روم',
  '🛡️ || صلاحيات • روم',
  '✉️ || دعوات • السيرفر',
  '🔊 || الانضمام • للصوت',
  '🔇 || مغادرة • الصوت',
  '🔇 || قطع • الصوت',
  '🎙️ || حالة • الصوت',
  '🔀 || التبديل • الصوتي',
  '🔀 || النقل • في • الصوت',
  '⚖️ || تايم • اوت',
  '🗑️ || حذف • رتبة',
  '✂️ || تعديل • رتبة',
  '🖊️ || تغير • اسم',
  '🖍️ || انشاء • رتبة'
];

test('كل الأسماء المطلوبة موجودة كرومات لوق', () => {
  const names = LOG_TYPES.map((t) => t.name);
  for (const expected of EXPECTED_NAMES) {
    assert.ok(names.includes(expected), `ناقص: ${expected}`);
  }
});

test('أسماء الرومات فريدة ومفاتيحها فريدة', () => {
  const names = LOG_TYPES.map((t) => t.name);
  const keys = LOG_TYPES.map((t) => t.key);
  assert.strictEqual(new Set(names).size, names.length);
  assert.strictEqual(new Set(keys).size, keys.length);
});

test('كل نوع له لون وتصنيف معروف', () => {
  for (const type of LOG_TYPES) {
    assert.ok(typeof type.color === 'number', `${type.key} بدون لون`);
    assert.ok(CATEGORIES[type.category], `${type.key} تصنيف غير معروف`);
    assert.ok(type.label.length > 0);
  }
});

test('getType و typeChoices يشتغلون', () => {
  assert.strictEqual(getType('memberJoin').name, '🏃 || انضمام • عضو');
  assert.strictEqual(getType('nope'), null);
  const choices = typeChoices();
  assert.strictEqual(choices.length, LOG_TYPES.length);
  assert.ok(choices.every((c) => c.name && c.value));
});

test('عدد الأنواع 35 (34 من الصور + روم حذف روم الإضافي)', () => {
  assert.strictEqual(LOG_TYPES.length, 35);
});
