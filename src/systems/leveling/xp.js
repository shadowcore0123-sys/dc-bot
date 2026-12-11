import { sendGuildLog } from '../../utils/log.js';
import { elixEmbed } from '../../utils/embeds.js';

const cooldowns = new Map();

export function xpForLevel(level) {
  return 100 + (level * 75);
}

export async function awardMessageXP(message, client) {
  if (!message.guild || message.author.bot) return;
  const key = `${message.guild.id}:${message.author.id}`;
  const now = Date.now();
  const cooldown = client.config.xpCooldownSeconds * 1000;
  if (now - (cooldowns.get(key) || 0) < cooldown) return;
  cooldowns.set(key, now);

  const current = client.db.get('SELECT * FROM member_xp WHERE guild_id = ? AND user_id = ?', [message.guild.id, message.author.id]);
  const gain = 8 + Math.floor(Math.random() * 8);
  const newXP = Number(current?.xp || 0) + gain;
  let level = Number(current?.level || 0);
  let needed = xpForLevel(level);
  let leveledUp = false;

  while (newXP >= needed) {
    level += 1;
    needed += xpForLevel(level);
    leveledUp = true;
  }

  client.db.run(`
    INSERT INTO member_xp (guild_id, user_id, xp, level, messages, updated_at)
    VALUES (?, ?, ?, ?, 1, CURRENT_TIMESTAMP)
    ON CONFLICT(guild_id, user_id) DO UPDATE SET
      xp = excluded.xp,
      level = excluded.level,
      messages = member_xp.messages + 1,
      updated_at = CURRENT_TIMESTAMP
  `, [message.guild.id, message.author.id, newXP, level]);

  if (leveledUp) {
    const channel = message.channel;
    if (channel?.isTextBased()) {
      await channel.send({ embeds: [elixEmbed('Yeni seviye!', `${message.author} artık **Seviye ${level}**. Tebrikler!`, 0x7DD3A7)] }).catch(() => {});
    }
    await sendGuildLog(client, message.guild, 'Seviye yükseldi', `${message.author.tag} → Seviye **${level}**`);
  }
}
