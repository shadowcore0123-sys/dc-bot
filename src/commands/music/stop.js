import { SlashCommandBuilder, MessageFlags } from 'discord.js';
import { sameVoiceChannel } from '../../utils/permissions.js';
import { elixEmbed } from '../../utils/embeds.js';

export default {
  data: new SlashCommandBuilder().setName('stop').setDescription('Müziği durdurur ve kuyruğu temizler.'),
  async execute(interaction, client) {
    const player = client.lavalink?.getPlayer(interaction.guildId);
    if (!player) return interaction.reply({ content: 'Aktif bir müzik oynatıcısı yok.', flags: MessageFlags.Ephemeral });
    if (!sameVoiceChannel(interaction, player)) return interaction.reply({ content: 'Müziği kontrol etmek için VEXORYN ile aynı ses kanalında olmalısın.', flags: MessageFlags.Ephemeral });
    client.lavalink.destroyPlayer(interaction.guildId);
    await interaction.reply({ embeds: [elixEmbed('Oynatma durduruldu', 'Müzik durduruldu ve kuyruk temizlendi.', 0xE7B45E)] });
  }
};
