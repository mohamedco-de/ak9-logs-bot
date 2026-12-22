'use strict';

const fs = require('fs');
const path = require('path');

/**
 * مخزن إعدادات/بيانات بسيط على ملف JSON، لكل سيرفر مفتاحه لوحده.
 * - كتابة ذرّية (ملف مؤقت ثم إعادة تسمية) عشان ما يتلفش الملف لو البوت وقف فجأة.
 * - كتابة مؤجلة (debounce) عشان ما نكتبش على القرص مع كل رسالة.
 */
function defaultGuild() {
  return {
    prefix: null,
    logs: { channels: {}, enabled: {} },
    joinFilter: {
      enabled: false,
      minAccountAgeDays: 7,
      requireAvatar: true,
      action: 'log', // log | kick
      bypassRoleIds: [],
      whitelistUserIds: []
    },
    staff: { roleIds: [], channelIds: [], inactivityMinutes: 15, sessions: {} },
    hiring: { roleIds: [] },
    adminRoles: [],
    voice: { totals: {}, sessions: {}, excludeChannelIds: [] },
    autoLine: { enabled: false, channelIds: [], text: '━━━━━━━━━━━━━━━━━━━━', reaction: '📌', keepOne: true, lastMessageId: {} },
    autoReaction: { channels: {}, ignoreBots: true },
    entry: { roles: {} },
    voice247: { channelId: null, enabled: false },
    protection: {
      enabled: true,
      punish: false,
      windowSeconds: 10,
      thresholds: { ban: 3, kick: 3, channelDelete: 2, roleDelete: 2, roleCreate: 3 }
    }
  };
}

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function deepMerge(base, patch) {
  if (Array.isArray(base) || Array.isArray(patch)) return patch === undefined ? base : patch;
  if (typeof base !== 'object' || base === null) return patch === undefined ? base : patch;
  if (typeof patch !== 'object' || patch === null) return base;
  const out = { ...base };
  for (const key of Object.keys(patch)) {
    out[key] = deepMerge(base[key], patch[key]);
  }
  return out;
}

class Store {
  constructor(opts = {}) {
    this.file = opts.file || path.join(opts.dir || './data', 'store.json');
    this.writeDelayMs = opts.writeDelayMs == null ? 500 : opts.writeDelayMs;
    this.now = opts.now || (() => Date.now());
    this.data = { guilds: {} };
    this._timer = null;
    this._dirty = false;
    this._load();
  }

  _load() {
    try {
      if (fs.existsSync(this.file)) {
        const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          this.data = { guilds: parsed.guilds || {} };
        }
      }
    } catch (err) {
      // ملف تالف — نبدأ من جديد بدل ما نقع
      this.data = { guilds: {} };
    }
  }

  guild(guildId) {
    if (!this.data.guilds[guildId]) this.data.guilds[guildId] = defaultGuild();
    else this.data.guilds[guildId] = deepMerge(defaultGuild(), this.data.guilds[guildId]);
    return this.data.guilds[guildId];
  }

  get(guildId, pathStr, fallback) {
    const parts = String(pathStr).split('.');
    let cur = this.guild(guildId);
    for (const p of parts) {
      if (cur == null) return fallback;
      cur = cur[p];
    }
    return cur === undefined ? fallback : cur;
  }

  set(guildId, pathStr, value) {
    const parts = String(pathStr).split('.');
    const g = this.guild(guildId);
    let cur = g;
    for (let i = 0; i < parts.length - 1; i++) {
      const p = parts[i];
      if (typeof cur[p] !== 'object' || cur[p] === null) cur[p] = {};
      cur = cur[p];
    }
    cur[parts[parts.length - 1]] = value;
    this.save();
    return value;
  }

  delete(guildId, pathStr) {
    const parts = String(pathStr).split('.');
    const g = this.guild(guildId);
    let cur = g;
    for (let i = 0; i < parts.length - 1; i++) {
      const p = parts[i];
      if (typeof cur[p] !== 'object' || cur[p] === null) return false;
      cur = cur[p];
    }
    delete cur[parts[parts.length - 1]];
    this.save();
    return true;
  }

  allGuildIds() {
    return Object.keys(this.data.guilds);
  }

  save() {
    this._dirty = true;
    if (this.writeDelayMs <= 0) return this.flush();
    if (this._timer) return;
    this._timer = setTimeout(() => {
      this._timer = null;
      this.flush();
    }, this.writeDelayMs);
    if (this._timer.unref) this._timer.unref();
  }

  flush() {
    if (!this._dirty) return;
    const dir = path.dirname(this.file);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmp, this.file);
    this._dirty = false;
  }
}

module.exports = { Store, defaultGuild, deepMerge, clone };
