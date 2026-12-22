'use strict';

const os = require('os');
const path = require('path');
const fs = require('fs');
const { Store } = require('../src/store');

function tmpStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ak9-'));
  return new Store({ file: path.join(dir, 'store.json'), writeDelayMs: 0 });
}

function fakeChannel(id, name = 'channel') {
  const sent = [];
  return {
    id,
    name,
    sent,
    type: 0,
    async send(payload) {
      sent.push(payload);
      return { id: `msg-${sent.length}` };
    },
    messages: {
      async fetch() {
        return { id: 'old', deletable: true, async delete() { return true; } };
      }
    }
  };
}

function fakeGuild(id = 'g1') {
  const channels = new Map();
  const guild = {
    id,
    name: 'سيرفر تجريبي',
    ownerId: 'owner1',
    afkChannelId: null,
    roles: { everyone: { id: `${id}-everyone` } },
    channels: {
      cache: {
        get: (cid) => channels.get(cid) || null,
        find: () => null
      },
      async fetch(cid) {
        return channels.get(cid) || null;
      },
      async create() {
        throw new Error('not-implemented-in-test');
      }
    },
    members: {
      cache: new Map(),
      me: null,
      async fetch() {
        return this.cache;
      }
    },
    async fetchAuditLogs() {
      throw new Error('no-audit-in-test');
    },
    _addChannel(channel) {
      channels.set(channel.id, channel);
      return channel;
    }
  };
  return guild;
}

function fakeUser(id, { ageDays = 30, avatar = 'hash', bot = false, username = 'user' } = {}) {
  return {
    id,
    username,
    bot,
    avatar,
    createdTimestamp: Date.now() - ageDays * 86400000,
    displayAvatarURL: () => `https://cdn.example/${id}.png`
  };
}

function fakeMember(guild, user, roleIds = []) {
  const roleCache = new Map(roleIds.map((id) => [id, { id }]));
  roleCache.set(guild.id, { id: guild.id });
  return {
    id: user.id,
    user,
    guild,
    nickname: null,
    joinedTimestamp: Date.now() - 3600000,
    communicationDisabledUntilTimestamp: null,
    roles: { cache: roleCache },
    async kick() {
      return true;
    }
  };
}

module.exports = { tmpStore, fakeChannel, fakeGuild, fakeUser, fakeMember };
