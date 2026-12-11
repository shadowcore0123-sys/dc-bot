import { PermissionFlagsBits } from 'discord.js';
import { elixEmbed } from './embeds.js';

export async function sendGuildLog(client, guild, title, description, color = 0xA78BFA) {
  try {
    client.db.addSecurityEvent(guild.id, title, description, color);
  } catch (error) {
    console.error('[VEXORYN] Güvenlik geçmişi kaydedilemedi:', error.message);
  }

  try {
    const settings = client.db.getGuildSettings(guild.id);
    if (!settings?.log_channel_id) return false;
    const channel = guild.channels.cache.get(settings.log_channel_id)
      || await guild.channels.fetch(settings.log_channel_id).catch(() => null);
    if (!channel?.isTextBased()) return false;
    const me = guild.members.me;
    if (me && !channel.permissionsFor(me)?.has(PermissionFlagsBits.SendMessages)) return false;
    await channel.send({ embeds: [elixEmbed(title, description, color)] });
    return true;
  } catch (error) {
    console.error('[VEXORYN] Log gönderilemedi:', error.message);
    return false;
  }
}

