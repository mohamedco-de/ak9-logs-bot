'use strict';

const { COLORS } = require('../core/colors');
const { footer } = require('../core/embeds');
const { formatDuration } = require('../core/format');
const { resolveActor, AuditLogEvent } = require('../core/audit');

function memberAuthor(member) {
  return {
    name: member.user ? member.user.username : 'عضو',
    iconURL: member.user && member.user.displayAvatarURL ? member.user.displayAvatarURL({ size: 128 }) : undefined
  };
}

function avatarOf(member) {
  return member.user && member.user.displayAvatarURL ? member.user.displayAvatarURL({ size: 256 }) : undefined;
}

function voiceBase({ member, channel, now, color, title, description, extra = [] }) {
  return {
    color,
    author: memberAuthor(member),
    title,
    description,
    fields: [
      { name: 'العضو', value: `<@${member.id}>\n${member.id}` },
      { name: 'القناة', value: channel ? `<#${channel.id}>\n${channel.name}` : '—' },
      ...extra
    ],
    thumbnail: avatarOf(member),
    footerText: footer('الصوت', now)
  };
}

function buildVoiceJoin({ member, channel, now = Date.now() }) {
  return voiceBase({
    member,
    channel,
    now,
    color: COLORS.success,
    title: '🔊 انضمام للصوت',
    description: `<@${member.id}> انضم إلى القناة الصوتية.`
  });
}

function buildVoiceLeave({ member, channel, stayedMs = null, now = Date.now() }) {
  return voiceBase({
    member,
    channel,
    now,
    color: COLORS.warn,
    title: '🔇 مغادرة الصوت',
    description: `<@${member.id}> غادر القناة الصوتية.`,
    extra: stayedMs != null ? [{ name: 'مدة البقاء', value: formatDuration(stayedMs) }] : []
  });
}

function buildVoiceMove({ member, fromChannel, toChannel, actor = null, now = Date.now() }) {
  return {
    color: COLORS.info,
    author: memberAuthor(member),
    title: '🔀 نقل في الصوت',
    description: `تم نقل <@${member.id}> بين قنوات صوتية.`,
    fields: [
      { name: 'العضو', value: `<@${member.id}>\n${member.id}` },
      { name: 'من', value: fromChannel ? `<#${fromChannel.id}>\n${fromChannel.name}` : '—' },
      { name: 'إلى', value: toChannel ? `<#${toChannel.id}>\n${toChannel.name}` : '—' },
      { name: 'بواسطة', value: actor ? `<@${actor.id}>` : 'نقل ذاتي/غير معروف' }
    ],
    thumbnail: avatarOf(member),
    footerText: footer('الصوت', now)
  };
}

function buildVoiceMute({ member, channel, kind, active, actor = null, now = Date.now() }) {
  const label = kind === 'deaf' ? 'صمّ' : 'كتم';
  return voiceBase({
    member,
    channel,
    now,
    color: active ? COLORS.danger : COLORS.success,
    title: '🔇 قطع الصوت',
    description: `تم ${active ? '' : 'فك '}${label} <@${member.id}> من الإدارة.`,
    extra: [{ name: 'الحالة', value: `${label}: ${active ? 'مفعّل' : 'ملغي'}` }, { name: 'بواسطة', value: actor ? `<@${actor.id}>` : 'غير معروف' }]
  });
}

function buildVoiceState({ member, channel, changes, now = Date.now() }) {
  return voiceBase({
    member,
    channel,
    now,
    color: COLORS.info,
    title: '🎙️ حالة الصوت',
    description: `<@${member.id}> غيّر حالة الصوت.`,
    extra: [{ name: 'التغييرات', value: changes.join('\n') || '—' }]
  });
}

function buildVoiceSwitch({ member, channel, changes, now = Date.now() }) {
  return voiceBase({
    member,
    channel,
    now,
    color: COLORS.info,
    title: '🔀 التبديل الصوتي',
    description: `<@${member.id}> بدّل حالة البث/الكاميرا.`,
    extra: [{ name: 'الحالة', value: changes.join('\n') || '—' }]
  });
}

function diffVoiceState(oldState, newState) {
  const selfChanges = [];
  const serverChanges = [];
  const switchChanges = [];
  if (!oldState.selfMute !== !newState.selfMute) selfChanges.push(`كتم ذاتي: ${newState.selfMute ? 'مفعّل' : 'ملغي'}`);
  if (!oldState.selfDeaf !== !newState.selfDeaf) selfChanges.push(`صمّ ذاتي: ${newState.selfDeaf ? 'مفعّل' : 'ملغي'}`);
  if (!oldState.serverMute !== !newState.serverMute) serverChanges.push({ kind: 'mute', active: !!newState.serverMute });
  if (!oldState.serverDeaf !== !newState.serverDeaf) serverChanges.push({ kind: 'deaf', active: !!newState.serverDeaf });
  if (!oldState.selfVideo !== !newState.selfVideo) switchChanges.push(`الكاميرا: ${newState.selfVideo ? 'شغالة' : 'مقفلة'}`);
  if (!!oldState.streaming !== !!newState.streaming) switchChanges.push(`البث: ${newState.streaming ? 'شغال' : 'وقف'}`);
  return { selfChanges, serverChanges, switchChanges };
}

// ── المعالجات ────────────────────────────────────────────
async function onVoiceStateUpdate(ctx) {
  const { guild, oldState, newState, logger, voiceStats, excludedChannelIds = [], afkChannelId = null } = ctx;
  const member = newState.member || oldState.member;
  if (!member || member.user.bot) return [];
  const results = [];
  const oldChannel = oldState.channel;
  const newChannel = newState.channel;
  const oldId = oldState.channelId;
  const newId = newState.channelId;

  // إحصاء الساعات الصوتية — الرومات المستثناة وروم الخمول ما تتحسبش
  const counts = (channelId) => Boolean(channelId) && !excludedChannelIds.includes(channelId) && channelId !== afkChannelId;
  if (voiceStats) {
    if (oldId && oldId !== newId) voiceStats.stop(guild.id, member.id, oldChannel ? oldChannel.name : null);
    if (counts(newId) && newId !== oldId) voiceStats.start(guild.id, member.id, newId, newChannel ? newChannel.name : null);
  }

  if (!oldId && newId) {
    results.push(await logger.emit(guild, 'voiceJoin', buildVoiceJoin({ member, channel: newChannel })));
    return results;
  }

  if (oldId && !newId) {
    const stayedMs = voiceStats ? voiceStats.lastStayedMs(guild.id, member.id) : null;
    results.push(await logger.emit(guild, 'voiceLeave', buildVoiceLeave({ member, channel: oldChannel, stayedMs })));
    return results;
  }

  if (oldId && newId && oldId !== newId) {
    const actor = await resolveActor(guild, AuditLogEvent.MemberMove, member.id);
    results.push(await logger.emit(guild, 'voiceMove', buildVoiceMove({ member, fromChannel: oldChannel, toChannel: newChannel, actor })));
    return results;
  }

  const { selfChanges, serverChanges, switchChanges } = diffVoiceState(oldState, newState);
  for (const change of serverChanges) {
    const actor = await resolveActor(guild, change.active ? AuditLogEvent.MemberDisconnect : AuditLogEvent.MemberDisconnect, member.id);
    results.push(
      await logger.emit(guild, 'voiceMute', buildVoiceMute({ member, channel: newChannel, kind: change.kind, active: change.active, actor }))
    );
  }
  if (selfChanges.length) {
    results.push(await logger.emit(guild, 'voiceState', buildVoiceState({ member, channel: newChannel, changes: selfChanges })));
  }
  if (switchChanges.length) {
    results.push(await logger.emit(guild, 'voiceSwitch', buildVoiceSwitch({ member, channel: newChannel, changes: switchChanges })));
  }
  return results;
}

module.exports = {
  buildVoiceJoin,
  buildVoiceLeave,
  buildVoiceMove,
  buildVoiceMute,
  buildVoiceState,
  buildVoiceSwitch,
  diffVoiceState,
  onVoiceStateUpdate
};
