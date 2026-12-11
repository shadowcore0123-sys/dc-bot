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

  function close() {
    save();
    db.close();
  }

  return {
    run, get, all, ensureGuild, getGuildSettings, updateGuildSettings,
    addRatReference, getRatReferences, clearRatReferences,
    getRatStrike, addRatStrike, resetRatStrike,
    close, path: dbPath
  };
}
