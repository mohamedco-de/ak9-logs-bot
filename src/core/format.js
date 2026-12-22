'use strict';

function pad(n) {
  return String(n).padStart(2, '0');
}

// مدة مقروءة بالعربي: "3 ساعات و12 دقيقة"
function formatDuration(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const parts = [];
  if (days) parts.push(`${days} يوم`);
  if (hours) parts.push(`${hours} ساعة`);
  if (minutes) parts.push(`${minutes} دقيقة`);
  if (!days && !hours && !minutes) parts.push(`${seconds} ثانية`);
  return parts.join(' و');
}

// ساعات ودقائق مختصرة للإحصاءات: "12س 40د"
function shortDuration(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  if (h <= 0) return `${m}د`;
  return `${h}س ${pad(m)}د`;
}

// تاريخ مقروء بتوقيت مصر/السعودية (يستخدم في الملفات والملخصات)
function formatDate(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function truncate(text, max = 1000) {
  const s = String(text == null ? '' : text);
  return s.length <= max ? s : s.slice(0, max - 1) + '…';
}

module.exports = { formatDuration, shortDuration, formatDate, truncate };
