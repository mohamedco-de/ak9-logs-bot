'use strict';

const { PermissionFlagsBits, MessageFlags } = require('discord.js');
const { findCommand } = require('./commands/registry');
const { errorEmbed } = require('./commands/context');

const MENTION_USER = /^<@!?(\d{17,20})>$/;
const MENTION_ROLE = /^<@&(\d{17,20})>$/;
const MENTION_CHANNEL = /^<#(\d{17,20})>$/;
const ID_ONLY = /^\d{17,20}$/;

const TRUE_WORDS = ['1', 'on', 'true', 'نعم', 'تفعيل', 'شغل', 'صح'];
const FALSE_WORDS = ['0', 'off', 'false', 'لا', 'تعطيل', 'ايقاف', 'إيقاف', 'خطأ'];

function parseBool(token) {
  const t = String(token || '').toLowerCase();
  if (TRUE_WORDS.includes(t)) return true;
  if (FALSE_WORDS.includes(t)) return false;
  return undefined;
}

class Router {
  constructor({ client, store, commands, deps = {}, defaultPrefix = '!' }) {
    this.client = client;
    this.store = store;
    this.commands = commands;
    this.deps = deps;
    this.defaultPrefix = defaultPrefix;
  }

  prefixFor(guildId) {
    if (!guildId) return this.defaultPrefix;
    return this.store.get(guildId, 'prefix', null) || this.defaultPrefix;
  }

  ctxFor({ guild, member, channel, prefix, options, isSlash, interaction, message, reply }) {
    return {
      client: this.client,
      guild,
      member,
      channel,
      prefix,
      options,
      isSlash,
      interaction,
      message,
      store: this.store,
      logger: this.deps.logger,
      staff: this.deps.staff,
      voice: this.deps.voice,
      autoLine: this.deps.autoLine,
      autoReaction: this.deps.autoReaction,
      entryRouting: this.deps.entryRouting,
      voice247: this.deps.voice247,
      protection: this.deps.protection,
      reply
    };
  }

  async handleInteraction(interaction) {
    if (!interaction.isChatInputCommand || !interaction.isChatInputCommand()) return { status: 'ignored' };
    if (!interaction.guild) return { status: 'ignored', reason: 'dm' };
    const command = findCommand(this.commands, interaction.commandName);
    if (!command) return { status: 'unknown-command' };

    const options = {};
    for (const opt of command.options || []) {
      let value;
      if (opt.type === 'user') value = interaction.options.getMember(opt.name) || interaction.options.getUser(opt.name);
      else if (opt.type === 'channel') value = interaction.options.getChannel(opt.name);
      else if (opt.type === 'role') value = interaction.options.getRole(opt.name);
      else if (opt.type === 'integer') value = interaction.options.getInteger(opt.name);
      else if (opt.type === 'boolean') value = interaction.options.getBoolean(opt.name);
      else value = interaction.options.getString(opt.name);
      if (value !== null && value !== undefined) options[opt.name] = value;
    }

    const reply = async (payload) => {
      const body = typeof payload === 'string' ? { content: payload } : payload;
      if (interaction.deferred && !interaction.replied) {
        const { ephemeral, ...rest } = body;
        return interaction.editReply(rest);
      }
      if (interaction.replied) return interaction.followUp({ ...body, flags: MessageFlags.Ephemeral });
      return interaction.reply({ ...body, flags: MessageFlags.Ephemeral });
    };

    // نأكد التفاعل فورًا: أوامر زي /لوقات بتاخد وقت أطول من 3 ثواني، ولو ما ردّناش
    // في المهلة دي ديسكورد بيعتبر إن البوت ما استجابش والرد النهائي بيضيع.
    if (!interaction.deferred && !interaction.replied) {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral }).catch(() => {});
    }

    if (command.admin !== false && !interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
      return reply({ embeds: [errorEmbed('هذا الأمر يحتاج صلاحية "إدارة السيرفر".')] });
    }

    const ctx = this.ctxFor({
      guild: interaction.guild,
      member: interaction.member,
      channel: interaction.channel,
      prefix: '/',
      options,
      isSlash: true,
      interaction,
      reply
    });

    try {
      await command.run(ctx);
      return { status: 'ok', command: command.name };
    } catch (err) {
      console.error('[AK9] interaction command failed:', command.name, err && err.message);
      await reply({ embeds: [errorEmbed('صار خطأ أثناء تنفيذ الأمر: ' + (err.message || err))] }).catch(() => {});
      return { status: 'error', error: err.message };
    }
  }

  async handleMessage(message) {
    if (!message.guild || !message.author || message.author.bot) return { status: 'ignored' };
    const prefix = this.prefixFor(message.guild.id);
    if (!message.content || !message.content.startsWith(prefix)) return { status: 'ignored', reason: 'no-prefix' };

    const withoutPrefix = message.content.slice(prefix.length).trim();
    const [rawName, ...args] = withoutPrefix.split(/\s+/);
    const command = findCommand(this.commands, rawName);
    if (!command) return { status: 'unknown-command', name: rawName };

    if (command.admin !== false && !message.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      await message.reply({ embeds: [errorEmbed('هذا الأمر يحتاج صلاحية "إدارة السيرفر".')], allowedMentions: { parse: [] } });
      return { status: 'forbidden' };
    }

    const options = await this.parsePrefixOptions(command, args, message);
    const reply = (payload) => {
      const body = typeof payload === 'string' ? { content: payload } : payload;
      return message.channel.send({ ...body, allowedMentions: { parse: [] } });
    };

    const ctx = this.ctxFor({
      guild: message.guild,
      member: message.member,
      channel: message.channel,
      prefix,
      options,
      isSlash: false,
      message,
      reply
    });

    try {
      await command.run(ctx);
      return { status: 'ok', command: command.name, options };
    } catch (err) {
      await reply({ embeds: [errorEmbed('صار خطأ أثناء تنفيذ الأمر: ' + (err.message || err))] }).catch(() => {});
      return { status: 'error', error: err.message };
    }
  }

  /**
   * تحليل أوامر النص:
   * - يدعم الأسماء:  !فلتر تفعيل نعم اقل_عمر 4
   * - ويدعم الترتيب: !فلتر نعم 4
   * - الخيار النصي المسمّى ياخد باقي السطر لحد ما يقابل اسم خيار تاني.
   */
  async parsePrefixOptions(command, args, message) {
    const opts = command.options || [];
    const byName = new Map(opts.map((o) => [o.name, o]));
    const values = {};
    const positional = [];
    let i = 0;

    while (i < args.length) {
      const token = args[i];
      const opt = byName.get(token);
      if (!opt) {
        positional.push(token);
        i += 1;
        continue;
      }
      if (opt.type === 'string') {
        const rest = [];
        i += 1;
        while (i < args.length && !byName.has(args[i])) {
          rest.push(args[i]);
          i += 1;
        }
        values[opt.name] = rest.join(' ');
      } else {
        const raw = args[i + 1];
        i += 2;
        const value = await this.coerce(opt, raw, message);
        if (value !== undefined) values[opt.name] = value;
      }
    }

    let pi = 0;
    for (let oi = 0; oi < opts.length && pi < positional.length; oi++) {
      const opt = opts[oi];
      if (values[opt.name] !== undefined) continue;
      if (opt.type === 'string' && oi === opts.length - 1) {
        values[opt.name] = positional.slice(pi).join(' ');
        pi = positional.length;
        break;
      }
      const value = await this.coerce(opt, positional[pi], message);
      pi += 1;
      if (value !== undefined) values[opt.name] = value;
    }
    return values;
  }

  async coerce(opt, raw, message) {
    if (raw === undefined || raw === null || raw === '') return undefined;
    if (opt.type === 'user') return (await this.resolveMember(message, raw)) || undefined;
    if (opt.type === 'channel') return this.resolveChannel(message, raw) || undefined;
    if (opt.type === 'role') return this.resolveRole(message, raw) || undefined;
    if (opt.type === 'boolean') return parseBool(raw);
    if (opt.type === 'integer') {
      const n = parseInt(raw, 10);
      return Number.isNaN(n) ? undefined : n;
    }
    return String(raw);
  }

  async resolveMember(message, token) {
    const mention = token.match(MENTION_USER);
    const id = mention ? mention[1] : ID_ONLY.test(token) ? token : null;
    if (id) {
      try {
        return (await message.guild.members.fetch(id)) || null;
      } catch (_) {
        return null;
      }
    }
    const name = token.replace(/^@/, '').toLowerCase();
    return message.guild.members.cache.find((m) => m.user.username.toLowerCase() === name || (m.displayName || '').toLowerCase() === name) || null;
  }

  resolveChannel(message, token) {
    const mention = token.match(MENTION_CHANNEL);
    const id = mention ? mention[1] : ID_ONLY.test(token) ? token : null;
    if (id) return message.guild.channels.cache.get(id) || null;
    const name = token.replace(/^#/, '');
    return message.guild.channels.cache.find((c) => c.name === name) || null;
  }

  resolveRole(message, token) {
    const mention = token.match(MENTION_ROLE);
    const id = mention ? mention[1] : ID_ONLY.test(token) ? token : null;
    if (id) return message.guild.roles.cache.get(id) || null;
    const name = token.replace(/^@/, '');
    return message.guild.roles.cache.find((r) => r.name === name) || null;
  }
}

module.exports = { Router, parseBool };
