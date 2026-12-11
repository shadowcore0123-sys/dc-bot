import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';

export default {
  data: new SlashCommandBuilder().setName('warnings').setDescription('Bir üyenin uyarı geçmişini gösterir.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('uye').setDescription('Geçmişi gösterilecek üye').setRequired(true)),
  async execute(interaction, client) {
    const user = interaction.options.getUser('uye');
    const rows = client.db.all('SELECT * FROM warnings WHERE guild_id = ? AND user_id = ? ORDER BY id DESC LIMIT 10', [interaction.guildId, user.id]);
    const body = rows.length
      ? rows.map(row => `**#${row.id}** • ${row.reason}\nYetkili: <@${row.moderator_id}> • <t:${Math.floor(new Date(row.created_at + ' UTC').getTime() / 1000)}:R>`).join('\n\n')
      : 'Bu üye için kayıtlı uyarı bulunamadı.';
    await interaction.reply({ embeds: [elixEmbed(`${user.tag} • Uyarı geçmişi`, body)] , ephemeral: true });
  }
};
