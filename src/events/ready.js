import { Events, ActivityType } from 'discord.js';
import { initializeMusic } from '../systems/music/manager.js';

export default {
  name: Events.ClientReady,
  once: true,
  async execute(client) {
    console.log(`\n[VEXORYN] ${client.user.tag} olarak Ã§evrimiÃ§i.`);
    console.log(`[VEXORYN] ${client.guilds.cache.size} sunucuda hizmet veriyor.`);
    client.user.setActivity('/help â€¢ VEXORYN', { type: ActivityType.Listening });
    await initializeMusic(client).catch((error) => console.error('[VEXORYN MUSIC] BaÅŸlatÄ±lamadÄ±:', error.message));
    if (client.config.dashboard.enabled) {
      const { startDashboard } = await import('../dashboard/server.js');
      client.dashboardServer = startDashboard(client);
    }
  }
};

