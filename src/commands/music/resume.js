import { SlashCommandBuilder, MessageFlags } from 'discord.js';
import { sameVoiceChannel } from '../../utils/permissions.js';
import { elixEmbed } from '../../utils/embeds.js';

export default {
  data: new SlashCommandBuilder().setName('resume').setDescription('Duraklatılmış müziği devam ettirir.'),
  async execute(interaction, client) {
    const player = client.lavalink?.getPlayer(interaction.guildId);
    if (!player?.paused) return interaction.reply({ content: 'Duraklatılmış bir parça bulunamadı.', flags: MessageFlags.Ephemeral });
    if (!sameVoiceChannel(interaction, player)) return interaction.reply({ content: 'Müziği kontrol etmek için VEXORYN ile aynı ses kanalında olmalısın.', flags: MessageFlags.Ephemeral });
    player.audioPlayer.unpause();
    player.paused = false;
    await interaction.reply({ embeds: [elixEmbed('Müzik devam ediyor', 'Oynatma yeniden başlatıldı.', 0x7DD3A7)] });
  }
};
