import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';

export default {
  data: new SlashCommandBuilder().setName('slowmode').setDescription('Mevcut kanala yavaÅŸ mod sÃ¼resi ayarlar.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addIntegerOption(o => o.setName('saniye').setDescription('0-21600 saniye').setMinValue(0).setMaxValue(21600).setRequired(true)),
  async execute(interaction) {
    const seconds = interaction.options.getInteger('saniye');
    if (!interaction.channel?.setRateLimitPerUser) return interaction.reply({ content: 'Bu kanalda yavaÅŸ mod ayarlanamÄ±yor.', ephemeral: true });
    await interaction.channel.setRateLimitPerUser(seconds, `VEXORYN â€¢ ${interaction.user.tag}`);
    await interaction.reply({ embeds: [elixEmbed('YavaÅŸ mod gÃ¼ncellendi', seconds ? `KullanÄ±cÄ±lar artÄ±k **${seconds} saniyede** bir mesaj gÃ¶nderebilir.` : 'YavaÅŸ mod kapatÄ±ldÄ±.', 0x7DD3A7)] });
  }
};

