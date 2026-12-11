import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';
import { sendGuildLog } from '../../utils/log.js';

export default {
  data: new SlashCommandBuilder().setName('lock').setDescription('Mevcut kanalı üyeler için kilitler.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  async execute(interaction, client) {
    await interaction.channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: false });
    await interaction.reply({ embeds: [elixEmbed('Kanal kilitlendi', `${interaction.channel} artık @everyone için mesaj göndermeye kapalı.`, 0xE7B45E)] });
    await sendGuildLog(client, interaction.guild, 'Kanal kilitlendi', `${interaction.user.tag} tarafından ${interaction.channel} kilitlendi.`);
  }
};
