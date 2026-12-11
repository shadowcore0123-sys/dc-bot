import { SlashCommandBuilder } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';

export default {
  data: new SlashCommandBuilder()
    .setName('userinfo').setDescription('Bir üyenin bilgilerini gösterir.')
    .addUserOption(option => option.setName('uye').setDescription('Bilgileri gösterilecek üye').setRequired(false)),
  async execute(interaction) {
    const user = interaction.options.getUser('uye') || interaction.user;
    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    const embed = elixEmbed(`${user.username} • Kullanıcı bilgisi`, `**Etiket:** ${user.tag}\n**ID:** ${user.id}`);
    embed.setThumbnail(user.displayAvatarURL({ size: 512 }));
    embed.addFields(
      { name: 'Hesap oluşturma', value: `<t:${Math.floor(user.createdTimestamp / 1000)}:D>`, inline: true },
      { name: 'Sunucuya katılma', value: member?.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:D>` : 'Bilinmiyor', inline: true },
      { name: 'En yüksek rol', value: member?.roles?.highest?.name || '—', inline: true }
    );
    await interaction.reply({ embeds: [embed] });
  }
};
