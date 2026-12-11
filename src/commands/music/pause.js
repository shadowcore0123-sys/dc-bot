import { SlashCommandBuilder, MessageFlags } from 'discord.js';
import { sameVoiceChannel } from '../../utils/permissions.js';
import { elixEmbed } from '../../utils/embeds.js';

export default {
  data: new SlashCommandBuilder().setName('pause').setDescription('Çalan parçayı duraklatır.'),
  async execute(interaction, client) {
    const player = client.lavalink?.getPlayer(interaction.guildId);
    if (!player?.playing) return interaction.reply({ content: 'Şu anda çalan bir parça yok.', flags: MessageFlags.Ephemeral });
    if (!sameVoiceChannel(interaction, player)) return interaction.reply({ content: 'Müziği kontrol etmek için VEXORYN ile aynı ses kanalında olmalısın.', flags: MessageFlags.Ephemeral });
    player.audioPlayer.pause();
    player.paused = true;
    await interaction.reply({ embeds: [elixEmbed('Müzik duraklatıldı', 'Devam etmek için `/resume` kullan.')] });
  }
};
