import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';

export default {
  data: new SlashCommandBuilder().setName('slowmode').setDescription('Mevcut kanala yavaş mod süresi ayarlar.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addIntegerOption(o => o.setName('saniye').setDescription('0-21600 saniye').setMinValue(0).setMaxValue(21600).setRequired(true)),
  async execute(interaction) {
    const seconds = interaction.options.getInteger('saniye');
    if (!interaction.channel?.setRateLimitPerUser) return interaction.reply({ content: 'Bu kanalda yavaş mod ayarlanamıyor.', ephemeral: true });
    await interaction.channel.setRateLimitPerUser(seconds, `VEXORYN • ${interaction.user.tag}`);
    await interaction.reply({ embeds: [elixEmbed('Yavaş mod güncellendi', seconds ? `Kullanıcılar artık **${seconds} saniyede** bir mesaj gönderebilir.` : 'Yavaş mod kapatıldı.', 0x7DD3A7)] });
  }
};

