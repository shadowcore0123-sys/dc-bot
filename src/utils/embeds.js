import { EmbedBuilder } from 'discord.js';

export function elixEmbed(title, description, color = 0xA78BFA) {
  return new EmbedBuilder()
    .setColor(color)
    .setTitle(`${title}`)
    .setDescription(description || '—')
    .setFooter({ text: 'VEXORYN • All-in-One Discord System' })
    .setTimestamp();
}

export function errorEmbed(message) {
  return elixEmbed('Bir şeyler ters gitti', message, 0xEF6464);
}

export function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0) return 'Bilinmiyor';
  const total = Math.floor(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return hours ? `${hours}s ${minutes}d ${seconds}sn` : `${minutes}d ${seconds}sn`;
}
