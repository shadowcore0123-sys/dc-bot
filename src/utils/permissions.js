import { PermissionFlagsBits } from 'discord.js';

export function botCan(guild, permission) {
  return Boolean(guild.members.me?.permissions.has(permission));
}

export function userCan(interaction, permission) {
  return Boolean(interaction.memberPermissions?.has(permission));
}

export function sameVoiceChannel(interaction, player) {
  const userChannelId = interaction.member?.voice?.channelId;
  return Boolean(userChannelId && player?.voiceChannelId && userChannelId === player.voiceChannelId);
}

export { PermissionFlagsBits };
