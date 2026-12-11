import { SlashCommandBuilder, MessageFlags } from 'discord.js';
import { elixEmbed, formatDuration } from '../../utils/embeds.js';

export default {
  data: new SlashCommandBuilder().setName('nowplaying').setDescription('Şu anda çalan parçayı gösterir.'),
  async execute(interaction, client) {
    const player = client.lavalink?.getPlayer(interaction.guildId);
    const track = player?.track;
    if (!track) return interaction.reply({ content: 'Şu anda çalan parça bulunamadı.', flags: MessageFlags.Ephemeral });
    const embed = elixEmbed(
      'Now Playing',
      `**${track.title}**\n**Süre:** ${track.duration ? formatDuration(track.duration) : 'Bilinmiyor'}\n**Durum:** ${player.paused ? 'Duraklatıldı' : 'Çalıyor'}`
    );
    await interaction.reply({ embeds: [embed] });
  }
};
