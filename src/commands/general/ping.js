import { SlashCommandBuilder } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';

export default {
  data: new SlashCommandBuilder().setName('ping').setDescription('VEXORYN baÄŸlantÄ± gecikmesini gÃ¶sterir.'),
  async execute(interaction, client) {
    const sent = await interaction.reply({ embeds: [elixEmbed('Ping', 'BaÄŸlantÄ± Ã¶lÃ§Ã¼lÃ¼yorâ€¦')], fetchReply: true });
    const latency = sent.createdTimestamp - interaction.createdTimestamp;
    await interaction.editReply({ embeds: [elixEmbed('BaÄŸlantÄ± durumu', `**Gateway:** ${client.ws.ping} ms\n**YanÄ±t:** ${latency} ms\n**Durum:** Ã‡evrimiÃ§i`, 0x7DD3A7)] });
  }
};

