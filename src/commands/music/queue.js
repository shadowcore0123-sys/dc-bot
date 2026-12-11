import { SlashCommandBuilder, MessageFlags } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';

export default {
  data: new SlashCommandBuilder().setName('queue').setDescription('Müzik kuyruğunu gösterir.'),
  async execute(interaction, client) {
    const player = client.lavalink?.getPlayer(interaction.guildId);
    if (!player) return interaction.reply({ content: 'Bu sunucuda aktif bir müzik kuyruğu yok.', flags: MessageFlags.Ephemeral });
    const tracks = player.queue;
    const body = [
      player.track ? `**Şimdi:** ${player.track.title}` : '**Şimdi:** —',
      '',
      ...tracks.slice(0, 10).map((track, index) => `**${index + 1}.** ${track.title}`)
    ].join('\n');
    await interaction.reply({ embeds: [elixEmbed(`Müzik kuyruğu • ${tracks.length} sıradaki parça`, body)] });
  }
};
