import { SlashCommandBuilder, MessageFlags } from 'discord.js';
import { sameVoiceChannel } from '../../utils/permissions.js';
import { elixEmbed } from '../../utils/embeds.js';

export default {
  data: new SlashCommandBuilder()
    .setName('volume')
    .setDescription('Müzik ses seviyesini ayarlar.')
    .addIntegerOption(option => option.setName('seviye').setDescription('1-100').setMinValue(1).setMaxValue(100).setRequired(true)),
  async execute(interaction, client) {
    const player = client.lavalink?.getPlayer(interaction.guildId);
    if (!player) return interaction.reply({ content: 'Aktif bir müzik oynatıcısı yok.', flags: MessageFlags.Ephemeral });
    if (!sameVoiceChannel(interaction, player)) return interaction.reply({ content: 'Müziği kontrol etmek için VEXORYN ile aynı ses kanalında olmalısın.', flags: MessageFlags.Ephemeral });
    const volume = interaction.options.getInteger('seviye');
    player.volume = volume;
    const resource = player.audioPlayer.state.resource;
    resource?.volume?.setVolume(volume / 100);
    await interaction.reply({ embeds: [elixEmbed('Ses seviyesi güncellendi', `Yeni ses seviyesi: **${volume}%**`, 0x7DD3A7)] });
  }
};
