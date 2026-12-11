import { Events } from 'discord.js';
import { inspectJoin } from '../systems/security/guard.js';
import { elixEmbed } from '../utils/embeds.js';

export default {
  name: Events.GuildMemberAdd,
  async execute(member, client) {
    await inspectJoin(member, client).catch((error) => console.error('[VEXORYN JOIN]', error.message));
    const settings = client.db.getGuildSettings(member.guild.id);
    if (!settings.welcome_channel_id) return;
    const channel = member.guild.channels.cache.get(settings.welcome_channel_id);
    if (channel?.isTextBased()) {
      await channel.send({ embeds: [elixEmbed('Aramıza hoş geldin!', `${member} sunucuya katıldı. Şu anda **${member.guild.memberCount}** üyeyiz.`, 0x7DD3A7)] }).catch(() => {});
    }
  }
};

