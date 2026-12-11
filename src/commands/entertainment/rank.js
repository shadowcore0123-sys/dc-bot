import { SlashCommandBuilder } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';
import { xpForLevel } from '../../systems/leveling/xp.js';

export default {
  data: new SlashCommandBuilder().setName('rank').setDescription('Seviye ve XP bilgini gösterir.')
    .addUserOption(o => o.setName('uye').setDescription('Bilgileri gösterilecek üye').setRequired(false)),
  async execute(interaction, client) {
    const user = interaction.options.getUser('uye') || interaction.user;
    const row = client.db.get('SELECT * FROM member_xp WHERE guild_id = ? AND user_id = ?', [interaction.guildId, user.id]);
    const xp = Number(row?.xp || 0);
    const level = Number(row?.level || 0);
    const next = xpForLevel(level);
    const earnedBeforeLevel = Array.from({ length: level }, (_, index) => xpForLevel(index)).reduce((sum, value) => sum + value, 0);
    const progress = Math.max(0, xp - earnedBeforeLevel);
    const percent = Math.min(100, Math.floor(progress / next * 100));
    const filled = Math.round(percent / 10);
    const bar = `${'▰'.repeat(filled)}${'▱'.repeat(10 - filled)}`;
    const embed = elixEmbed(`${user.username} • Rank`, `**Seviye:** ${level}\n**Toplam XP:** ${xp}\n**Mesaj:** ${row?.messages || 0}\n\n${bar} **${percent}%**\n${progress} / ${next} XP`);
    embed.setThumbnail(user.displayAvatarURL({ size: 256 }));
    await interaction.reply({ embeds: [embed] });
  }
};
