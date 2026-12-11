import { SlashCommandBuilder, MessageFlags } from 'discord.js';
import { sameVoiceChannel } from '../../utils/permissions.js';
import { elixEmbed } from '../../utils/embeds.js';

export default {
  data: new SlashCommandBuilder()
    .setName('loop')
    .setDescription('Tekrar modunu ayarlar.')
    .addStringOption(option => option
      .setName('mod')
      .setDescription('Tekrar modu')
      .setRequired(true)
      .addChoices(
        { name: 'Kapalı', value: 'off' },
        { name: 'Parça', value: 'track' },
        { name: 'Kuyruk', value: 'queue' }
      )),
  async execute(interaction, client) {
    const player = client.lavalink?.getPlayer(interaction.guildId);
    if (!player) return interaction.reply({ content: 'Aktif bir müzik oynatıcısı yok.', flags: MessageFlags.Ephemeral });
    if (!sameVoiceChannel(interaction, player)) return interaction.reply({ content: 'Müziği kontrol etmek için VEXORYN ile aynı ses kanalında olmalısın.', flags: MessageFlags.Ephemeral });
    const mode = interaction.options.getString('mod');
    player.loop = mode;
    const label = { off: 'Kapalı', track: 'Tek parça', queue: 'Tüm kuyruk' }[mode];
    await interaction.reply({ embeds: [elixEmbed('Tekrar modu güncellendi', `Mod: **${label}**`, 0x7DD3A7)] });
  }
};
