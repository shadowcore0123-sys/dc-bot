import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';
import { sendGuildLog } from '../../utils/log.js';

export default {
  data: new SlashCommandBuilder().setName('unlock').setDescription('Mevcut kanalın @everyone mesaj iznini varsayılana döndürür.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  async execute(interaction, client) {
    await interaction.channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: null });
    await interaction.reply({ embeds: [elixEmbed('Kanal kilidi kaldırıldı', `${interaction.channel} için @everyone mesaj izni varsayılana döndürüldü.`, 0x7DD3A7)] });
    await sendGuildLog(client, interaction.guild, 'Kanal kilidi kaldırıldı', `${interaction.user.tag} tarafından ${interaction.channel} açıldı.`);
  }
};
