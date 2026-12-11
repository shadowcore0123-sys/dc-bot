import { SlashCommandBuilder } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';

export default {
  data: new SlashCommandBuilder().setName('ping').setDescription('VEXORYN bağlantı gecikmesini gösterir.'),
  async execute(interaction, client) {
    const sent = await interaction.reply({ embeds: [elixEmbed('Ping', 'Bağlantı ölçülüyor…')], fetchReply: true });
    const latency = sent.createdTimestamp - interaction.createdTimestamp;
    await interaction.editReply({ embeds: [elixEmbed('Bağlantı durumu', `**Gateway:** ${client.ws.ping} ms\n**Yanıt:** ${latency} ms\n**Durum:** Çevrimiçi`, 0x7DD3A7)] });
  }
};

