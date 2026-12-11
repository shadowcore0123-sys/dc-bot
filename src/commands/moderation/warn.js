import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';
import { sendGuildLog } from '../../utils/log.js';

export default {
  data: new SlashCommandBuilder().setName('warn').setDescription('Bir üyeye uyarı kaydı ekler.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('uye').setDescription('Uyarılacak üye').setRequired(true))
    .addStringOption(o => o.setName('sebep').setDescription('Uyarı sebebi').setMaxLength(400).setRequired(true)),
  async execute(interaction, client) {
    const user = interaction.options.getUser('uye');
    const reason = interaction.options.getString('sebep');
    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    if (!member) return interaction.reply({ content: 'Bu üye sunucuda bulunamadı.', ephemeral: true });
    client.db.run('INSERT INTO warnings (guild_id, user_id, moderator_id, reason) VALUES (?, ?, ?, ?)', [interaction.guildId, user.id, interaction.user.id, reason]);
    const count = client.db.get('SELECT COUNT(*) AS count FROM warnings WHERE guild_id = ? AND user_id = ?', [interaction.guildId, user.id])?.count || 0;
    await interaction.reply({ embeds: [elixEmbed('Uyarı kaydedildi', `**Üye:** ${user.tag}\n**Sebep:** ${reason}\n**Toplam uyarı:** ${count}`, 0xE7B45E)] });
    await sendGuildLog(client, interaction.guild, 'Uyarı verildi', `**Üye:** ${user.tag}\n**Yetkili:** ${interaction.user.tag}\n**Sebep:** ${reason}\n**Toplam:** ${count}`, 0xE7B45E);
  }
};
