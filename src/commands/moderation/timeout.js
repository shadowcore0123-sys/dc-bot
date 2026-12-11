import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';
import { sendGuildLog } from '../../utils/log.js';

export default {
  data: new SlashCommandBuilder().setName('timeout').setDescription('Bir üyeye zaman aşımı uygular.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(o => o.setName('uye').setDescription('Zaman aşımı uygulanacak üye').setRequired(true))
    .addIntegerOption(o => o.setName('dakika').setDescription('Süre (1-40320 dakika)').setMinValue(1).setMaxValue(40320).setRequired(true))
    .addStringOption(o => o.setName('sebep').setDescription('İşlem sebebi').setMaxLength(400).setRequired(false)),
  async execute(interaction, client) {
    const user = interaction.options.getUser('uye');
    const minutes = interaction.options.getInteger('dakika');
    const reason = interaction.options.getString('sebep') || 'Sebep belirtilmedi';
    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    if (!member?.moderatable) return interaction.reply({ content: 'Bu üyeye zaman aşımı uygulayamıyorum. Rol hiyerarşisini kontrol et.', ephemeral: true });
    await member.timeout(minutes * 60 * 1000, `${reason} | Yetkili: ${interaction.user.tag}`);
    await interaction.reply({ embeds: [elixEmbed('Zaman aşımı uygulandı', `**Üye:** ${user.tag}\n**Süre:** ${minutes} dakika\n**Sebep:** ${reason}`, 0xE7B45E)] });
    await sendGuildLog(client, interaction.guild, 'Timeout işlemi', `**Üye:** ${user.tag}\n**Süre:** ${minutes} dakika\n**Yetkili:** ${interaction.user.tag}\n**Sebep:** ${reason}`, 0xE7B45E);
  }
};
