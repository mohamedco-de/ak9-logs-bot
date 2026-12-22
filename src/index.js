'use strict';

const { Client, GatewayIntentBits, Partials, Events } = require('discord.js');
const config = require('./config');
const { Store } = require('./store');
const { Logger } = require('./logs/logger');
const { Router } = require('./router');
const { allCommands } = require('./commands');
const { InviteTracker } = require('./security/invites');
const { Protection } = require('./security/protection');
const { handleJoin } = require('./security/joinFilter');
const { StaffSessions } = require('./staff/sessions');
const { VoiceStats } = require('./staff/voiceStats');
const { AutoLine } = require('./features/autoLine');
const { AutoReaction } = require('./features/autoReaction');
const { EntryRouting } = require('./features/entryRouting');
const { Voice247 } = require('./features/voice247');
const staffEmbeds = require('./staff/embeds');
const members = require('./logs/members');
const roles = require('./logs/roles');
const channelsLog = require('./logs/channels');
const messagesLog = require('./logs/messages');
const voiceLog = require('./logs/voice');
const serverLog = require('./logs/server');
const { resolveActor, AuditLogEvent } = require('./core/audit');

function c_user_id(client) {
  return client && client.user ? client.user.id : null;
}

function createBot() {
  const store = new Store({ dir: config.dataDir, file: `${config.dataDir}/store.json` });
  const logger = new Logger({ store });
  const invites = new InviteTracker();
  const protection = new Protection({ store, logger });
  const voice = new VoiceStats({ store });

  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildModeration,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.GuildMessageReactions,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.GuildVoiceStates,
      GatewayIntentBits.GuildInvites,
      GatewayIntentBits.GuildEmojisAndStickers
    ],
    partials: [Partials.Message, Partials.Channel, Partials.GuildMember, Partials.Reaction]
  });

  const staff = new StaffSessions({
    store,
    emit: async (event) => {
      const guild = client.guilds.cache.get(event.guildId);
      if (!guild) return;
      if (event.kind === 'checkin') {
        await logger.emit(guild, 'staffFollow', staffEmbeds.checkIn({ userId: event.userId, now: event.at }));
      } else if (event.kind === 'checkout') {
        await logger.emit(
          guild,
          'staffFollow',
          staffEmbeds.checkOut({
            userId: event.userId,
            durationMs: event.durationMs,
            automatic: event.automatic !== false,
            now: event.at
          })
        );
      }
    }
  });

  const autoLine = new AutoLine({ store });
  const autoReaction = new AutoReaction({ store });
  const entryRouting = new EntryRouting({ store });
  const voice247 = new Voice247({ store, client });

  const router = new Router({
    client,
    store,
    commands: allCommands(),
    defaultPrefix: config.defaultPrefix,
    deps: { logger, staff, voice, autoLine, autoReaction, entryRouting, voice247, protection }
  });

  // ── الجهوزية ───────────────────────────────────────────
  client.once(Events.ClientReady, async (c) => {
    console.log(`[AK9] جاهز: ${c.user.tag} — ${c.guilds.cache.size} سيرفر`);
    for (const guild of c.guilds.cache.values()) {
      await invites.refresh(guild);
      for (const state of guild.voiceStates.cache.values()) {
        if (!state.channelId || !state.member || state.member.user.bot) continue;
        if (guild.afkChannelId && state.channelId === guild.afkChannelId) continue;
        voice.start(guild.id, state.id, state.channelId, state.channel ? state.channel.name : null);
      }
    }
    // الأوامر تتسجل على كل سيرفر البوت فيه: ظهور فوري، ومن غير نسخة عامة مكررة
    const { deployToGuild } = require('./commands/deploy');
    for (const guild of c.guilds.cache.values()) {
      try {
        await deployToGuild(guild.id);
      } catch (err) {
        console.error(`[AK9] تعذر تسجيل الأوامر على ${guild.name}:`, err.message);
      }
    }
    for (const guild of c.guilds.cache.values()) {
      await voice247.ensure(guild);
    }
    const sweepTimer = setInterval(() => {
      staff.sweepAll().catch((err) => console.error('[AK9] sweep:', err.message));
    }, 60000);
    if (sweepTimer.unref) sweepTimer.unref();
    const flushTimer = setInterval(() => store.flush(), 30000);
    if (flushTimer.unref) flushTimer.unref();
  });

  client.on(Events.GuildCreate, async (guild) => {
    try {
      const { deployToGuild } = require('./commands/deploy');
      await deployToGuild(guild.id);
      console.log(`[AK9] تم تسجيل الأوامر على سيرفر جديد: ${guild.name}`);
    } catch (err) {
      console.error('[AK9] deploy on guildCreate:', err.message);
    }
  });

  // ── الأعضاء ────────────────────────────────────────────
  client.on(Events.GuildMemberAdd, async (member) => {
    try {
      const invite = await invites.resolveJoin(member.guild);
      await members.onJoin({ member, logger, invite });
      await handleJoin({ member, logger, store });
      const routed = await entryRouting.handle(member);
      if (routed.status === 'failed' && routed.failed && routed.failed.length) {
        console.error('[AK9] entryRouting:', routed.failed.map((f) => f.reason).join(' | '));
      }
    } catch (err) {
      console.error('[AK9] memberAdd:', err.message);
    }
  });

  client.on(Events.GuildMemberRemove, async (member) => {
    try {
      const actor = await resolveActor(member.guild, AuditLogEvent.MemberKick, member.id);
      if (actor) await protection.check(member.guild, 'kick', actor.id);
      await members.onLeave({ member, logger, guild: member.guild });
    } catch (err) {
      console.error('[AK9] memberRemove:', err.message);
    }
  });

  client.on(Events.GuildMemberUpdate, async (oldMember, newMember) => {
    try {
      if (oldMember.partial && typeof oldMember.fetch === 'function') {
        oldMember = await oldMember.fetch();
      }
      await roles.onMemberRolesChanged({ guild: newMember.guild, oldMember, newMember, logger, store });
      await members.onMemberUpdate({ guild: newMember.guild, oldMember, newMember, logger });
    } catch (err) {
      console.error('[AK9] memberUpdate:', err.message);
    }
  });

  client.on(Events.GuildBanAdd, async (ban) => {
    try {
      const actor = await resolveActor(ban.guild, AuditLogEvent.MemberBanAdd, ban.user.id);
      if (actor) await protection.check(ban.guild, 'ban', actor.id);
      await members.onBan({ guild: ban.guild, user: ban.user, logger });
    } catch (err) {
      console.error('[AK9] banAdd:', err.message);
    }
  });

  client.on(Events.GuildBanRemove, async (ban) => {
    try {
      await members.onUnban({ guild: ban.guild, user: ban.user, logger });
    } catch (err) {
      console.error('[AK9] banRemove:', err.message);
    }
  });

  // ── الرسائل ────────────────────────────────────────────
  client.on(Events.MessageCreate, async (message) => {
    try {
      if (!message.guild || !message.author) return;
      const prefix = router.prefixFor(message.guild.id);
      const isCommand = !message.author.bot && Boolean(message.content) && message.content.startsWith(prefix);
      if (message.member) await staff.message(message.guild.id, message.member, message.channelId);
      if (isCommand) {
        await router.handleMessage(message);
        return;
      }
      await autoLine.handle(message, { isCommand: false });
      await autoReaction.handle(message);
    } catch (err) {
      console.error('[AK9] messageCreate:', err.message);
    }
  });

  client.on(Events.MessageUpdate, async (oldMessage, newMessage) => {
    try {
      if (!newMessage.guild) return;
      let before = oldMessage.content;
      if (before == null && oldMessage.partial) {
        try {
          before = (await oldMessage.fetch()).content;
        } catch (_) {
          before = null;
        }
      }
      await messagesLog.onMessageUpdate({ guild: newMessage.guild, oldMessage: { content: before }, newMessage, logger });
    } catch (err) {
      console.error('[AK9] messageUpdate:', err.message);
    }
  });

  client.on(Events.MessageDelete, async (message) => {
    try {
      if (!message.guild) return;
      await messagesLog.onMessageDelete({ guild: message.guild, message, logger });
    } catch (err) {
      console.error('[AK9] messageDelete:', err.message);
    }
  });

  client.on(Events.MessageBulkDelete, async (messages, channel) => {
    try {
      if (!channel.guild) return;
      await messagesLog.onMessageBulkDelete({ guild: channel.guild, messages, channel, logger });
    } catch (err) {
      console.error('[AK9] bulkDelete:', err.message);
    }
  });

  // ── الرومات ────────────────────────────────────────────
  client.on(Events.ChannelCreate, async (channel) => {
    try {
      if (!channel.guild) return;
      await channelsLog.onChannelCreate({ guild: channel.guild, channel, logger });
    } catch (err) {
      console.error('[AK9] channelCreate:', err.message);
    }
  });

  client.on(Events.ChannelUpdate, async (oldChannel, newChannel) => {
    try {
      if (!newChannel.guild) return;
      await channelsLog.onChannelUpdate({ guild: newChannel.guild, oldChannel, newChannel, logger });
    } catch (err) {
      console.error('[AK9] channelUpdate:', err.message);
    }
  });

  client.on(Events.ChannelDelete, async (channel) => {
    try {
      if (!channel.guild) return;
      const actor = await resolveActor(channel.guild, AuditLogEvent.ChannelDelete, channel.id);
      if (actor) await protection.check(channel.guild, 'channelDelete', actor.id);
      await channelsLog.onChannelDelete({ guild: channel.guild, channel, logger });
      const voiceCfg = store.get(channel.guild.id, 'voice247', {}) || {};
      if (voiceCfg.channelId === channel.id) {
        await voice247.stopForGuild(channel.guild.id);
        console.log('[AK9] الروم الصوتي 24/7 اتمسح — اتوقف الإعداد');
      }
    } catch (err) {
      console.error('[AK9] channelDelete:', err.message);
    }
  });

  // ── الرتب ──────────────────────────────────────────────
  client.on(Events.GuildRoleCreate, async (role) => {
    try {
      await roles.onRoleCreate({ guild: role.guild, role, logger });
      const actor = await resolveActor(role.guild, AuditLogEvent.RoleCreate, role.id);
      if (actor) await protection.check(role.guild, 'roleCreate', actor.id);
    } catch (err) {
      console.error('[AK9] roleCreate:', err.message);
    }
  });

  client.on(Events.GuildRoleUpdate, async (oldRole, newRole) => {
    try {
      await roles.onRoleUpdate({ guild: newRole.guild, oldRole, newRole, logger });
    } catch (err) {
      console.error('[AK9] roleUpdate:', err.message);
    }
  });

  client.on(Events.GuildRoleDelete, async (role) => {
    try {
      const actor = await resolveActor(role.guild, AuditLogEvent.RoleDelete, role.id);
      if (actor) await protection.check(role.guild, 'roleDelete', actor.id);
      await roles.onRoleDelete({ guild: role.guild, role, logger });
    } catch (err) {
      console.error('[AK9] roleDelete:', err.message);
    }
  });

  // ── الصوت ──────────────────────────────────────────────
  client.on(Events.VoiceStateUpdate, async (oldState, newState) => {
    try {
      const guild = newState.guild || oldState.guild;
      if (!guild) return;
      const member = newState.member || oldState.member;
      if (member && c_user_id(client) === member.id) {
        await voice247.onSelfUpdate(newState);
        return;
      }
      if (!member || member.user.bot) return;
      const excluded = store.get(guild.id, 'voice.excludeChannelIds', []) || [];
      await voiceLog.onVoiceStateUpdate({
        guild,
        oldState,
        newState,
        logger,
        voiceStats: voice,
        excludedChannelIds: excluded,
        afkChannelId: guild.afkChannelId || null
      });
    } catch (err) {
      console.error('[AK9] voiceState:', err.message);
    }
  });

  // ── السيرفر ────────────────────────────────────────────
  client.on(Events.GuildUpdate, async (oldGuild, newGuild) => {
    try {
      await serverLog.onGuildUpdate({ guild: newGuild, oldGuild, newGuild, logger });
    } catch (err) {
      console.error('[AK9] guildUpdate:', err.message);
    }
  });

  const simpleEvents = [
    ['GuildEmojiCreate', 'emoji', 'create'],
    ['GuildEmojiUpdate', 'emoji', 'update'],
    ['GuildEmojiDelete', 'emoji', 'delete'],
    ['GuildStickerCreate', 'sticker', 'create'],
    ['GuildStickerUpdate', 'sticker', 'update'],
    ['GuildStickerDelete', 'sticker', 'delete'],
    ['GuildSoundboardSoundCreate', 'sound', 'create'],
    ['GuildSoundboardSoundUpdate', 'sound', 'update'],
    ['GuildSoundboardSoundDelete', 'sound', 'delete']
  ];

  for (const [eventName, kind, action] of simpleEvents) {
    const event = Events[eventName];
    if (!event) continue;
    client.on(event, async (payload) => {
      try {
        const guild = payload.guild;
        if (!guild) return;
        if (kind === 'emoji') await serverLog.onEmojiChange({ guild, emoji: payload, logger }, action);
        else if (kind === 'sticker') await serverLog.onStickerChange({ guild, sticker: payload, logger }, action);
        else await serverLog.onSoundboardChange({ guild, sound: payload, logger }, action);
      } catch (err) {
        console.error(`[AK9] ${eventName}:`, err.message);
      }
    });
  }

  // ── الدعوات ────────────────────────────────────────────
  client.on(Events.InviteCreate, async (invite) => {
    try {
      if (!invite.guild) return;
      await channelsLog.onInviteCreate({ guild: invite.guild, invite, logger });
      await invites.refresh(invite.guild);
    } catch (err) {
      console.error('[AK9] inviteCreate:', err.message);
    }
  });

  client.on(Events.InviteDelete, async (invite) => {
    try {
      if (!invite.guild) return;
      await channelsLog.onInviteDelete({ guild: invite.guild, invite, logger });
      invites.noteDelete(invite);
    } catch (err) {
      console.error('[AK9] inviteDelete:', err.message);
    }
  });

  // ── الأوامر ────────────────────────────────────────────
  client.on(Events.InteractionCreate, async (interaction) => {
    try {
      await router.handleInteraction(interaction);
    } catch (err) {
      console.error('[AK9] interaction:', err.message);
    }
  });

  // عقاب الحماية: سحب رتب المخالف (لو مفعّل)
  protection.onPunish = async (guild, actorId, kind) => {
    const cfg = store.get(guild.id, 'protection', {});
    if (!cfg.punish) return;
    const member = await guild.members.fetch(actorId).catch(() => null);
    if (!member || member.id === guild.ownerId || member.user.bot) return;
    const me = guild.members.me;
    const removable = member.roles.cache.filter((r) => r.id !== guild.id && !r.managed && me && r.position < me.roles.highest.position);
    if (removable.size) await member.roles.remove(removable, `حماية السيرفر: ${kind}`).catch(() => {});
  };

  return { client, store, logger, staff, voice, autoLine, autoReaction, entryRouting, voice247, protection, router, invites };
}

async function main() {
  if (!config.token) {
    console.error('DISCORD_TOKEN غير موجود. انسخ .env.example إلى .env وحط التوكن.');
    process.exit(1);
  }
  const bot = createBot();
  process.on('unhandledRejection', (err) => console.error('[AK9] unhandledRejection:', err && err.message));
  const shutdown = () => {
    try {
      bot.store.flush();
    } catch (_) {}
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  await bot.client.login(config.token);
  return bot;
}

if (require.main === module) {
  main().catch((err) => {
    console.error('فشل تشغيل البوت:', err.message);
    process.exit(1);
  });
}

module.exports = { createBot, main };
