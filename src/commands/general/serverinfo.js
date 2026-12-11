import { SlashCommandBuilder } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';

export default {
  data: new SlashCommandBuilder().setName('serverinfo').setDescription('Bu sunucunun bilgilerini gösterir.'),
  async execute(interaction) {
    const guild = interaction.guild;
    const owner = await guild.fetchOwner().catch(() => null);
    const embed = elixEmbed(`${guild.name} • Sunucu bilgisi`, 'Sunucunun genel görünümü.');
    if (guild.iconURL()) embed.setThumbnail(guild.iconURL({ size: 256 }));
    embed.addFields(
      { name: 'Üyeler', value: String(guild.memberCount), inline: true },
      { name: 'Kanallar', value: String(guild.channels.cache.size), inline: true },
      { name: 'Roller', value: String(guild.roles.cache.size), inline: true },
      { name: 'Sahip', value: owner ? `${owner.user.tag}` : 'Bilinmiyor', inline: true },
      { name: 'Oluşturulma', value: `<t:${Math.floor(guild.createdTimestamp / 1000)}:D>`, inline: true },
      { name: 'Sunucu ID', value: guild.id, inline: true }
    );
    await interaction.reply({ embeds: [embed] });
  }
};
