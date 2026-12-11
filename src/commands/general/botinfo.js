import path from 'node:path';
import { SlashCommandBuilder, AttachmentBuilder } from 'discord.js';
import { elixEmbed, formatDuration } from '../../utils/embeds.js';

export default {
  data: new SlashCommandBuilder().setName('botinfo').setDescription('VEXORYN hakkında bilgi verir.'),
  async execute(interaction, client) {
    const embed = elixEmbed('VEXORYN System Information', 'Sunucu yönetimi, güvenlik ve eğlence tek merkezde.');
    embed.setThumbnail(client.user.displayAvatarURL({ size: 256 }));
    embed.addFields(
      { name: 'Bot', value: `**${client.user.tag}**`, inline: true },
      { name: 'Sunucular', value: String(client.guilds.cache.size), inline: true },
      { name: 'Komutlar', value: String(client.commands.size), inline: true },
      { name: 'Sahip', value: client.config.ownerId ? `<@${client.config.ownerId}>` : 'Ayarlanmamış', inline: true },
      { name: 'Uptime', value: formatDuration(process.uptime() * 1000), inline: true },
      { name: 'Node.js', value: process.version, inline: true },
      { name: 'Müzik', value: client.lavalink?.useable ? 'Hazır' : 'Kapalı', inline: true }
    );
    const image = new AttachmentBuilder(path.resolve('fotoraflar', 'botinfo.png'), { name: 'vexoryn-botinfo.png' });
    embed.setImage('attachment://vexoryn-botinfo.png');
    await interaction.reply({ embeds: [embed], files: [image] });
  }
};
