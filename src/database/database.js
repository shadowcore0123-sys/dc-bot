import fs from 'node:fs';
import path from 'node:path';
import initSqlJs from 'sql.js';

export async function createDatabase() {
  const SQL = await initSqlJs();
  const dataDir = path.resolve(process.env.RAILWAY_VOLUME_MOUNT_PATH || 'data');
  const dbPath = path.join(dataDir, 'elix.sqlite');
  fs.mkdirSync(dataDir, { recursive: true });

  const db = fs.existsSync(dbPath)
    ? new SQL.Database(new Uint8Array(fs.readFileSync(dbPath)))
    : new SQL.Database();

  db.run(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS guild_settings (
      guild_id TEXT PRIMARY KEY,
      log_channel_id TEXT,
      welcome_channel_id TEXT,
      rat_channel_id TEXT,
      rat_protection INTEGER NOT NULL DEFAULT 0,
      anti_spam INTEGER NOT NULL DEFAULT 0,
      link_filter INTEGER NOT NULL DEFAULT 0,
      raid_protection INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS warnings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      moderator_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS member_xp (
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      xp INTEGER NOT NULL DEFAULT 0,
      level INTEGER NOT NULL DEFAULT 0,
      messages INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (guild_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS rat_references (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      file_path TEXT NOT NULL,
      name TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS rat_strikes (
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      strike_count INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (guild_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS dashboard_admins (
      user_id TEXT PRIMARY KEY,
      added_by TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS dashboard_sessions (
      session_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      username TEXT NOT NULL,
      csrf_token TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS dashboard_sessions_user ON dashboard_sessions(user_id);
    CREATE TABLE IF NOT EXISTS music_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      title TEXT NOT NULL,
      author TEXT,
      url TEXT,
      thumbnail TEXT,
      requester_id TEXT,
      requester_name TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS music_history_guild_created ON music_history(guild_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS security_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      color INTEGER NOT NULL DEFAULT 10979450,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS security_events_guild_created ON security_events(guild_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS giveaways (
      id TEXT PRIMARY KEY,
      guild_id TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      message_id TEXT,
      prize TEXT NOT NULL,
      winner_count INTEGER NOT NULL,
      ends_at TEXT NOT NULL,
      created_by TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      winners TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      ended_at TEXT
    );
    CREATE INDEX IF NOT EXISTS giveaways_status_ends ON giveaways(status, ends_at);
    CREATE TABLE IF NOT EXISTS giveaway_entries (
      giveaway_id TEXT NOT NULL REFERENCES giveaways(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL,
      entered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (giveaway_id, user_id)
    );
  `);

  const guildSettingColumns = db.prepare('PRAGMA table_info(guild_settings)');
  const existingSettingColumns = new Set();
  while (guildSettingColumns.step()) {
    existingSettingColumns.add(guildSettingColumns.getAsObject().name);
  }
  guildSettingColumns.free();
  if (!existingSettingColumns.has('rat_channel_id')) {
    db.run('ALTER TABLE guild_settings ADD COLUMN rat_channel_id TEXT');
  }
  if (!existingSettingColumns.has('rat_protection')) {
    db.run('ALTER TABLE guild_settings ADD COLUMN rat_protection INTEGER NOT NULL DEFAULT 0');
  }

  db.run("DELETE FROM music_history WHERE created_at < datetime('now', '-90 days')");
  db.run("DELETE FROM security_events WHERE created_at < datetime('now', '-90 days')");
  db.run("DELETE FROM dashboard_sessions WHERE datetime(expires_at) <= datetime('now')");
  const save = () => fs.writeFileSync(dbPath, Buffer.from(db.export()));
  save();

  function run(sql, params = []) {
    db.run(sql, params);
    save();
  }

  function get(sql, params = []) {
    const statement = db.prepare(sql);
    try {
      statement.bind(params);
      return statement.step() ? statement.getAsObject() : null;
    } finally {
      statement.free();
    }
  }

  function all(sql, params = []) {
    const statement = db.prepare(sql);
    const rows = [];
    try {
      statement.bind(params);
      while (statement.step()) rows.push(statement.getAsObject());
      return rows;
    } finally {
      statement.free();
    }
  }

  function ensureGuild(guildId) {
    const existing = get('SELECT guild_id FROM guild_settings WHERE guild_id = ?', [guildId]);
    if (!existing) {
      db.run('INSERT INTO guild_settings (guild_id) VALUES (?)', [guildId]);
      save();
    }
  }

  function getGuildSettings(guildId) {
    ensureGuild(guildId);
    return get('SELECT * FROM guild_settings WHERE guild_id = ?', [guildId]);
  }

  function updateGuildSettings(guildId, fields) {
    ensureGuild(guildId);
    const allowed = new Set(['log_channel_id', 'welcome_channel_id', 'rat_channel_id', 'rat_protection', 'anti_spam', 'link_filter', 'raid_protection']);
    const entries = Object.entries(fields).filter(([key]) => allowed.has(key));
    if (!entries.length) return;
    const sql = `UPDATE guild_settings SET ${entries.map(([key]) => `${key} = ?`).join(', ')} WHERE guild_id = ?`;
    run(sql, [...entries.map(([, value]) => value), guildId]);
  }

  function addRatReference(guildId, filePath, name) {
    run('INSERT INTO rat_references (guild_id, file_path, name) VALUES (?, ?, ?)', [guildId, filePath, name]);
  }

  function getRatReferences(guildId) {
    return all('SELECT * FROM rat_references WHERE guild_id = ? ORDER BY id', [guildId]);
  }

  function clearRatReferences(guildId) {
    run('DELETE FROM rat_references WHERE guild_id = ?', [guildId]);
  }

  function getRatStrike(guildId, userId) {
    return get('SELECT strike_count FROM rat_strikes WHERE guild_id = ? AND user_id = ?', [guildId, userId])?.strike_count || 0;
  }

  function addRatStrike(guildId, userId) {
    const count = getRatStrike(guildId, userId) + 1;
    run(
      `INSERT INTO rat_strikes (guild_id, user_id, strike_count, updated_at)
       VALUES (?, ?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(guild_id, user_id) DO UPDATE SET
       strike_count = excluded.strike_count,
       updated_at = excluded.updated_at`,
      [guildId, userId, count]
    );
    return count;
  }

  function resetRatStrike(guildId, userId) {
    run('DELETE FROM rat_strikes WHERE guild_id = ? AND user_id = ?', [guildId, userId]);
  }

  function getDashboardAdmins() {
    return all('SELECT user_id, added_by, created_at FROM dashboard_admins ORDER BY created_at');
  }

  function isDashboardAdmin(userId) {
    return Boolean(get('SELECT user_id FROM dashboard_admins WHERE user_id = ?', [userId]));
  }

  function addDashboardAdmin(userId, addedBy) {
    run('INSERT INTO dashboard_admins (user_id, added_by) VALUES (?, ?)', [userId, addedBy]);
  }

  function removeDashboardAdmin(userId) {
    run('DELETE FROM dashboard_admins WHERE user_id = ?', [userId]);
  }

  function revokeDashboardSessions(userId) {
    run('DELETE FROM dashboard_sessions WHERE user_id = ?', [userId]);
  }

  function createDashboardSession(session) {
    db.run("DELETE FROM dashboard_sessions WHERE datetime(expires_at) <= datetime('now')");
    run(
      'INSERT INTO dashboard_sessions (session_id, user_id, username, csrf_token, expires_at) VALUES (?, ?, ?, ?, ?)',
      [session.sessionId, session.userId, session.username, session.csrfToken, session.expiresAt]
    );
  }

  function getDashboardSession(sessionId) {
    return get(
      "SELECT session_id, user_id, username, csrf_token, expires_at FROM dashboard_sessions WHERE session_id = ? AND datetime(expires_at) > datetime('now')",
      [sessionId]
    );
  }

  function deleteDashboardSession(sessionId) {
    run('DELETE FROM dashboard_sessions WHERE session_id = ?', [sessionId]);
  }

  function logMusicPlay(guildId, track) {
    db.run(
      `INSERT INTO music_history
       (guild_id, title, author, url, thumbnail, requester_id, requester_name)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        guildId,
        String(track.title || 'Bilinmeyen parça').slice(0, 256),
        String(track.author || '').slice(0, 256),
        track.url || null,
        track.thumbnail || null,
        track.requester?.id || null,
        track.requester?.globalName || track.requester?.username || null
      ]
    );
    db.run("DELETE FROM music_history WHERE created_at < datetime('now', '-90 days')");
    save();
  }

  function getMusicHistory(guildId, limit = 100) {
    return all(
      'SELECT id, guild_id, title, author, url, thumbnail, requester_id, requester_name, created_at FROM music_history WHERE guild_id = ? ORDER BY created_at DESC LIMIT ?',
      [guildId, Math.max(1, Math.min(200, Math.trunc(limit)))]
    );
  }

  function addSecurityEvent(guildId, title, description, color) {
    db.run(
      'INSERT INTO security_events (guild_id, title, description, color) VALUES (?, ?, ?, ?)',
      [guildId, String(title).slice(0, 256), String(description).slice(0, 4000), color]
    );
    db.run("DELETE FROM security_events WHERE created_at < datetime('now', '-90 days')");
    save();
  }

  function getSecurityEvents(guildId, limit = 100) {
    return all(
      'SELECT id, title, description, color, created_at FROM security_events WHERE guild_id = ? ORDER BY created_at DESC LIMIT ?',
      [guildId, Math.max(1, Math.min(200, Math.trunc(limit)))]
    );
  }

  function createGiveaway(giveaway) {
    run(
      `INSERT INTO giveaways
       (id, guild_id, channel_id, prize, winner_count, ends_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        giveaway.id,
        giveaway.guildId,
        giveaway.channelId,
        giveaway.prize,
        giveaway.winnerCount,
        giveaway.endsAt,
        giveaway.createdBy
      ]
    );
  }

  function activateGiveaway(id, messageId) {
    run("UPDATE giveaways SET message_id = ?, status = 'active' WHERE id = ? AND status = 'pending'", [messageId, id]);
  }

  function getGiveaway(id) {
    return get('SELECT * FROM giveaways WHERE id = ?', [id]);
  }

  function getActiveGiveaways(guildId = null) {
    if (guildId) {
      return all("SELECT * FROM giveaways WHERE guild_id = ? AND status = 'active' ORDER BY ends_at", [guildId]);
    }
    return all("SELECT * FROM giveaways WHERE status = 'active' ORDER BY ends_at");
  }

  function getDueGiveaways() {
    return all("SELECT * FROM giveaways WHERE status = 'active' AND datetime(ends_at) <= datetime('now') ORDER BY ends_at");
  }

  function addGiveawayEntry(giveawayId, userId) {
    db.run('INSERT OR IGNORE INTO giveaway_entries (giveaway_id, user_id) VALUES (?, ?)', [giveawayId, userId]);
    const added = db.getRowsModified() > 0;
    if (added) save();
    return added;
  }

  function getGiveawayEntries(giveawayId) {
    return all('SELECT user_id FROM giveaway_entries WHERE giveaway_id = ? ORDER BY entered_at', [giveawayId]);
  }

  function endGiveaway(id, winners) {
    db.run(
      `UPDATE giveaways
       SET status = 'ended', winners = ?, ended_at = CURRENT_TIMESTAMP
       WHERE id = ? AND status = 'active'`,
      [JSON.stringify(winners), id]
    );
    const updated = db.getRowsModified() > 0;
    if (updated) save();
    return updated;
  }

  function cancelGiveaway(id) {
    run("UPDATE giveaways SET status = 'cancelled', ended_at = CURRENT_TIMESTAMP WHERE id = ? AND status IN ('pending', 'active')", [id]);
  }

  function close() {
    save();
    db.close();
  }

  return {
    run, get, all, ensureGuild, getGuildSettings, updateGuildSettings,
    addRatReference, getRatReferences, clearRatReferences,
    getRatStrike, addRatStrike, resetRatStrike,
    getDashboardAdmins, isDashboardAdmin, addDashboardAdmin, removeDashboardAdmin,
    createDashboardSession, getDashboardSession, deleteDashboardSession, revokeDashboardSessions,
    logMusicPlay, getMusicHistory, addSecurityEvent, getSecurityEvents,
    createGiveaway, activateGiveaway, getGiveaway, getActiveGiveaways,
    getDueGiveaways, addGiveawayEntry, getGiveawayEntries, endGiveaway, cancelGiveaway,
    close, path: dbPath
  };
}
