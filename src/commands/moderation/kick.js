import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';
import { sendGuildLog } from '../../utils/log.js';

export default {
  data: new SlashCommandBuilder().setName('kick').setDescription('Bir üyeyi sunucudan çıkarır.')
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption(o => o.setName('uye').setDescription('Çıkarılacak üye').setRequired(true))
    .addStringOption(o => o.setName('sebep').setDescription('İşlem sebebi').setMaxLength(400).setRequired(false)),
  async execute(interaction, client) {
    const user = interaction.options.getUser('uye');
    const reason = interaction.options.getString('sebep') || 'Sebep belirtilmedi';
    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    if (!member || !member.kickable) return interaction.reply({ content: 'Bu üyeyi çıkaramıyorum. Üyenin sunucuda olduğunu ve rol sırasını kontrol et.', ephemeral: true });
    await member.kick(`${reason} | Yetkili: ${interaction.user.tag}`);
    await interaction.reply({ embeds: [elixEmbed('Üye sunucudan çıkarıldı', `**Üye:** ${user.tag}\n**Sebep:** ${reason}`, 0xE7B45E)] });
    await sendGuildLog(client, interaction.guild, 'Kick işlemi', `**Üye:** ${user.tag}\n**Yetkili:** ${interaction.user.tag}\n**Sebep:** ${reason}`, 0xE7B45E);
  }
};
