'use strict';

// يبني قسم «اللوقات المستخدمة» في README من الكود نفسه:
// كل روم لوق + اللي يتسجل فيه، وبعده كل الأوامر بخياراتها، وبعده صلاحيات البوت.
// التشغيل: npm run docs

const fs = require('fs');
const path = require('path');
const { LOG_TYPES, CATEGORIES } = require('../src/logs/types');
const { allCommands } = require('../src/commands');

const START = '<!-- AK9:REFERENCE:START -->';
const END = '<!-- AK9:REFERENCE:END -->';

// وصف مختصر لكل لوق: إيه اللي بيتسجل فيه
const DESCRIPTIONS = {
  memberJoin: 'دخول عضو + الدعوة اللي دخل بها',
  memberLeave: 'خروج عضو + مدة بقائه والرتب اللي كانت معاه',
  memberBan: 'حظر عضو + المشرف اللي حظره والسبب',
  memberUnban: 'فك الحظر + المشرف',
  memberKick: 'طرد عضو + المشرف (يتعرف عليه من Audit Log)',
  memberTimeout: 'تايم أوت وفك التايم أوت + المدة والمشرف',
  nameChange: 'تغيير اسم/نك العضو (قبل وبعد)',
  accountCheck: 'فلتر الانضمام: حساب جديد/بدون صورة، وتخطي بوابة التحقق',
  roleAdd: 'منح رتبة: المشرف، العضو، الرتبة، والمصدر',
  roleRemove: 'سحب رتبة: المشرف، العضو، والرتبة',
  roleCreate: 'إنشاء رتبة جديدة + اللي عملها',
  roleDelete: 'حذف رتبة + اللي عملها',
  roleUpdate: 'تعديل رتبة: الاسم/اللون/الصلاحيات (قبل وبعد)',
  dangerousPerms: 'رتبة أخدت صلاحية خطيرة (Administrator / Manage Roles / Ban…)',
  adminRoleGrant: 'منح رتبة من قائمة الرتب الإدارية',
  messageEdit: 'تعديل رسالة: المحتوى قبل وبعد + رابط',
  messageDelete: 'حذف رسالة: المحتوى والمرفقات + اللي حذفها',
  bulkDelete: 'حذف جماعي للرسائل + العدد والروم',
  channelCreate: 'إنشاء روم جديد',
  channelDelete: 'حذف روم',
  channelUpdate: 'تعديل روم: الاسم/الموضوع/حد الأعضاء/الكاتيجوري',
  channelPerms: 'تعديل صلاحيات الروم (Permission Overwrites)',
  invites: 'إنشاء/حذف دعوة + عدد الاستخدامات',
  voiceJoin: 'دخول عضو قناة صوتية',
  voiceLeave: 'خروج عضو من الصوت + مدة بقائه',
  voiceMute: 'كتم/صمّ من الإدارة (سيرفر ميوت/ديفن)',
  voiceState: 'كتم/صمّ ذاتي من العضو',
  voiceSwitch: 'تشغيل/إيقاف البث أو الكاميرا',
  voiceMove: 'نقل عضو بين قناتين صوتيتين',
  serverUpdate: 'تعديل السيرفر: الاسم/الأيقونة/البانر/مستوى التحقق',
  emojiUpdate: 'إضافة/تعديل/حذف إيموجي',
  fileUpdate: 'ستيكرز وساوندبورد (إضافة/تعديل/حذف)',
  serverProtection: 'تنبيه الحركات الجماعية (باند/طرد/حذف رومات ورتب)',
  staffFollow: 'تسجيل دخول وخروج الإدارة تلقائيًا',
  hiringLog: 'تعيين عضو في الإدارة'
};

const OPTION_TYPES = {
  channel: 'روم',
  role: 'رتبة',
  string: 'نص',
  boolean: 'نعم/لا',
  integer: 'رقم',
  user: 'عضو'
};

const OPTION_SAMPLE = {
  channel: '#الروم',
  role: '@الرتبة',
  string: '<نص>',
  boolean: 'نعم',
  integer: '5',
  user: '@العضو'
};

function logSection() {
  const lines = [];
  const groups = new Map();
  for (const t of LOG_TYPES) {
    if (!groups.has(t.category)) groups.set(t.category, []);
    groups.get(t.category).push(t);
  }
  lines.push(`البوت بينشئ ${LOG_TYPES.length} روم لوق بأمر واحد \`/لوقات\` (كلهم جوّه كاتيجوري "لوقات السيرفر"). كل روم بيتسجل فيه نوع واحد بس، والأسماء مطابقة للصور المرجعية.`);
  lines.push('');
  lines.push('| # | الروم | إيه اللي بيتسجل فيه |');
  lines.push('|---|---|---|');
  let n = 0;
  for (const [cat, types] of groups) {
    lines.push(`| | **${CATEGORIES[cat] || cat}** | |`);
    for (const t of types) {
      n += 1;
      const roomName = String(t.name).replace(/\|/g, '\\|');
      lines.push(`| ${n} | ${roomName} | ${DESCRIPTIONS[t.key] || t.label} |`);
    }
  }
  return lines.join('\n');
}

function commandSection() {
  const cmds = allCommands();
  const lines = [];
  lines.push(`${cmds.length} أمر. كلهم شغالين سلاش \`/\` وبالبادئة \`!\` (أو البادئة اللي تتحدد بأمر \`/بادئة\`). أوامر الإعداد تحتاج صلاحية **إدارة السيرفر**.`);
  lines.push('');
  lines.push('| الأمر | الوظيفة | البادئة |');
  lines.push('|---|---|---|');
  for (const c of cmds) {
    const aliases = (c.aliases || []).map((a) => `\`!${a}\``).join('، ');
    lines.push(`| \`/${c.name}\` | ${c.description} | \`!${c.name}\`${aliases ? ' — ' + aliases : ''} |`);
  }
  lines.push('');
  lines.push('### خيارات كل أمر');
  for (const c of cmds) {
    const alias = (c.aliases || [])[0] || c.name;
    lines.push('');
    lines.push(`**\`/${c.name}\`** — ${c.description}`);
    const opts = c.options || [];
    if (!opts.length) {
      lines.push(`- مفيش خيارات. بالبادئة: \`!${alias}\``);
      continue;
    }
    for (const o of opts) {
      const type = OPTION_TYPES[o.type] || o.type;
      const req = o.required ? 'مطلوب' : 'اختياري';
      let extra = '';
      if (o.choices) {
        const list = typeof o.choices === 'function' ? o.choices() : o.choices;
        if (Array.isArray(list) && list.length) extra = ` — القيم: ${list.map((x) => x.name).slice(0, 12).join('، ')}`;
      }
      if (o.min !== undefined || o.max !== undefined) extra += ` — من ${o.min ?? ''} لـ ${o.max ?? ''}`;
      lines.push(`- \`${o.name}\` (${type}، ${req}): ${o.description}${extra}`);
    }
    const sample = opts.map((o) => `${o.name} ${OPTION_SAMPLE[o.type] || '<قيمة>'}`).join(' ');
    lines.push(`- مثال بالبادئة: \`!${c.name} ${sample}\``);
  }
  return lines.join('\n');
}

function permissionSection() {
  return [
    '| الصلاحية | ليه |',
    '|---|---|',
    '| View Channels | يشوف الرومات |',
    '| Send Messages | يبعت رسايل اللوقات والترحيب |',
    '| Embed Links | كل اللوقات إيمبدات |',
    '| Read Message History | يقرأ الرسائل المعدّلة/المحذوفة |',
    '| Add Reactions | الخط التلقائي والرياكشن التلقائي |',
    '| Manage Channels | إنشاء كاتيجوري ورومات `/لوقات` |',
    '| Manage Roles | إعطاء/سحب الرتب وسحب رتب المخالف (لازم رتبة البوت **فوق** الرتب اللي بيديرها) |',
    '| Kick Members | لوق الطرد ومعاقبة الحماية |',
    '| Ban Members | لوق الباند ومعاقبة الحماية |',
    '| Moderate Members | تايم أوت |',
    '| View Audit Log | يعرف مين عمل الحركة (من غيره حقل "المشرف" يطلع "غير معروف") |',
    '| Connect | يدخل الروم الصوتي 24/7 |',
    '| Speak | اختياري — لو عايز البوت يبان غير مصمّم (الكود بيدخله self-deaf) |',
    '',
    '**مهم:** رتبة البوت لازم تكون أعلى من أي رتبة بيديرها (إعطاء/سحب)، وإلا ديسكورد بيرفض الحركة.'
  ].join('\n');
}

function buildReference() {
  return [
    START,
    '## 13) اللوقات المستخدمة',
    '',
    '### اللوقات (الرومات اللي البوت بيعملها ويستخدمها)',
    '',
    logSection(),
    '',
    '### قائمة الأوامر',
    '',
    commandSection(),
    '',
    '### صلاحيات البوت',
    '',
    permissionSection(),
    END
  ].join('\n');
}

function main() {
  const readmePath = path.join(__dirname, '..', 'README.md');
  const readme = fs.readFileSync(readmePath, 'utf8');
  const block = buildReference();
  let next;
  if (readme.includes(START) && readme.includes(END)) {
    const before = readme.slice(0, readme.indexOf(START));
    const after = readme.slice(readme.indexOf(END) + END.length);
    next = before + block + after;
  } else {
    next = `${readme.trimEnd()}\n\n${block}\n`;
  }
  fs.writeFileSync(readmePath, next, 'utf8');
  console.log(`تم تحديث README: ${LOG_TYPES.length} لوق و${allCommands().length} أمر`);
}

if (require.main === module) main();

module.exports = { buildReference, logSection, commandSection, permissionSection };
