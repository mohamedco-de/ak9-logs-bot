'use strict';

/**
 * يتتبع الدعوات عشان يعرف مين دعا العضو الجديد.
 * المقارنة: نعدّ استخدامات كل كود قبل وبعد الانضمام ونشوف اللي زاد.
 */
class InviteTracker {
  constructor() {
    this.cache = new Map(); // guildId -> Map(code -> uses)
  }

  async refresh(guild) {
    try {
      const invites = await guild.invites.fetch();
      const map = new Map();
      for (const invite of invites.values()) {
        map.set(invite.code, invite.uses || 0);
      }
      this.cache.set(guild.id, map);
      return map;
    } catch (_) {
      return this.cache.get(guild.id) || new Map();
    }
  }

  async resolveJoin(guild) {
    const before = this.cache.get(guild.id) || new Map();
    let after;
    try {
      const invites = await guild.invites.fetch();
      after = new Map();
      let found = null;
      for (const invite of invites.values()) {
        const uses = invite.uses || 0;
        after.set(invite.code, uses);
        const previous = before.get(invite.code);
        if (previous != null && uses > previous && !found) {
          found = { code: invite.code, inviterId: invite.inviter ? invite.inviter.id : null, uses };
        }
      }
      this.cache.set(guild.id, after);
      return found;
    } catch (_) {
      return null;
    }
  }

  noteDelete(invite) {
    const map = this.cache.get(invite.guild ? invite.guild.id : null);
    if (map && invite.code) map.delete(invite.code);
  }
}

module.exports = { InviteTracker };
