import { SlashCommandBuilder } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';

export default {
  data: new SlashCommandBuilder().setName('leaderboard').setDescription('Sunucunun en yüksek XP sıralamasını gösterir.'),
  async execute(interaction, client) {
    const rows = client.db.all('SELECT user_id, xp, level FROM member_xp WHERE guild_id = ? ORDER BY xp DESC LIMIT 10', [interaction.guildId]);
    if (!rows.length) return interaction.reply({ embeds: [elixEmbed('XP sıralaması', 'Henüz sıralama oluşmadı. Sohbette aktif olarak XP kazanmaya başlayın.')] });
    const lines = rows.map((row, index) => `**${index + 1}.** <@${row.user_id}> — Seviye **${row.level}** · ${row.xp} XP`);
    await interaction.reply({ embeds: [elixEmbed('VEXORYN Leaderboard', lines.join('\n'))] });
  }
};

