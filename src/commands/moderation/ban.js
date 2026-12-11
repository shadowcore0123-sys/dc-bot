import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';
import { sendGuildLog } from '../../utils/log.js';

export default {
  data: new SlashCommandBuilder().setName('ban').setDescription('Bir üyeyi sunucudan yasaklar.')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption(o => o.setName('uye').setDescription('Yasaklanacak üye').setRequired(true))
    .addStringOption(o => o.setName('sebep').setDescription('İşlem sebebi').setMaxLength(400).setRequired(false)),
  async execute(interaction, client) {
    const user = interaction.options.getUser('uye');
    const reason = interaction.options.getString('sebep') || 'Sebep belirtilmedi';
    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    if (member && !member.bannable) return interaction.reply({ content: 'Bu üyeyi yasaklayamıyorum. Rol hiyerarşisini ve yetkilerimi kontrol et.', ephemeral: true });
    await interaction.guild.members.ban(user.id, { reason: `${reason} | Yetkili: ${interaction.user.tag}` });
    await interaction.reply({ embeds: [elixEmbed('Üye yasaklandı', `**Üye:** ${user.tag}\n**Sebep:** ${reason}`, 0xE77A7A)] });
    await sendGuildLog(client, interaction.guild, 'Ban işlemi', `**Üye:** ${user.tag}\n**Yetkili:** ${interaction.user.tag}\n**Sebep:** ${reason}`, 0xE77A7A);
  }
};
