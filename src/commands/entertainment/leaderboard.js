import { SlashCommandBuilder } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';

export default {
  data: new SlashCommandBuilder().setName('leaderboard').setDescription('Sunucunun en yÃ¼ksek XP sÄ±ralamasÄ±nÄ± gÃ¶sterir.'),
  async execute(interaction, client) {
    const rows = client.db.all('SELECT user_id, xp, level FROM member_xp WHERE guild_id = ? ORDER BY xp DESC LIMIT 10', [interaction.guildId]);
    if (!rows.length) return interaction.reply({ embeds: [elixEmbed('XP sÄ±ralamasÄ±', 'HenÃ¼z sÄ±ralama oluÅŸmadÄ±. Sohbette aktif olarak XP kazanmaya baÅŸlayÄ±n.')] });
    const lines = rows.map((row, index) => `**${index + 1}.** <@${row.user_id}> â€” Seviye **${row.level}** Â· ${row.xp} XP`);
    await interaction.reply({ embeds: [elixEmbed('VEXORYN Leaderboard', lines.join('\n'))] });
  }
};

