'use strict';

const { AuditLogEvent } = require('discord.js');

/**
 * يحاول معرفة مين عمل الحركة من سجل التدقيق (Audit Log).
 * لو البوت ما عنده صلاحية View Audit Log أو ما لقى الحركة يرجع null.
 */
async function resolveActor(guild, type, targetId, opts = {}) {
  const windowMs = opts.windowMs || 15000;
  try {
    const logs = await guild.fetchAuditLogs({ type, limit: 6 });
    const now = Date.now();
    for (const entry of logs.entries.values()) {
      if (now - entry.createdTimestamp > windowMs) continue;
      const target = entry.target;
      const entryTargetId = target && (target.id || (target.user && target.user.id));
      if (targetId && entryTargetId && entryTargetId !== targetId) continue;
      return entry.executor || null;
    }
  } catch (_) {
    /* ما عنده صلاحية — نتجاهل */
  }
  return null;
}

function actorField(actor, fallback = 'غير معروف') {
  if (!actor) return fallback;
  return `<@${actor.id}>`;
}

module.exports = { resolveActor, actorField, AuditLogEvent };
