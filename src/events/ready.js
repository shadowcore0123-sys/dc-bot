import { Events, ActivityType } from 'discord.js';
import { initializeMusic } from '../systems/music/manager.js';
import { initializeGiveaways } from '../systems/entertainment/giveaways.js';

export default {
  name: Events.ClientReady,
  once: true,
  async execute(client) {
    console.log(`\n[VEXORYN] ${client.user.tag} olarak çevrimiçi.`);
    console.log(`[VEXORYN] ${client.guilds.cache.size} sunucuda hizmet veriyor.`);
    client.user.setActivity('/help • VEXORYN', { type: ActivityType.Listening });
    await initializeMusic(client).catch((error) => console.error('[VEXORYN MUSIC] Başlatılamadı:', error.message));
    await initializeGiveaways(client).catch((error) => console.error('[VEXORYN GIVEAWAY] Başlatılamadı:', error.message));
    if (client.config.dashboard.enabled) {
      const { startDashboard } = await import('../dashboard/server.js');
      client.dashboardServer = startDashboard(client);
    }
  }
};

