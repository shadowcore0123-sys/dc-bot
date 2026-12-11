import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export function startDashboard(client) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.static(path.join(here, '../../dashboard/public')));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', bot: client.isReady() ? 'online' : 'starting' });
  });

  app.get('/api/status', (_req, res) => {
    const activePlayer = [...(client.lavalink?.players?.values?.() || [])]
      .find(player => player.track);
    const track = activePlayer?.track;
    res.json({
      name: client.user?.username || 'VEXORYN',
      avatar: client.user?.displayAvatarURL({ size: 128 }) || null,
      status: client.isReady() ? 'online' : 'starting',
      uptime: Math.floor(process.uptime()),
      ping: client.ws.ping,
      guilds: client.guilds.cache.size,
      users: client.guilds.cache.reduce((sum, guild) => sum + (guild.memberCount || 0), 0),
      musicEnabled: Boolean(client.lavalink),
      musicConnected: Boolean(client.lavalink?.useable),
      musicNowPlaying: track ? {
        title: track.title,
        author: track.author || '',
        thumbnail: track.thumbnail || null,
        url: track.url || null,
        duration: track.duration || 0,
        position: activePlayer.audioPlayer.state.resource?.playbackDuration || 0,
        paused: activePlayer.paused,
        guild: client.guilds.cache.get(activePlayer.guildId)?.name || ''
      } : null,
      database: path.basename(client.db.path)
    });
  });

  const server = app.listen(client.config.dashboard.port, client.config.dashboard.host, () => {
    console.log(`[VEXORYN PANEL] Listening on ${client.config.dashboard.host}:${client.config.dashboard.port}`);
  });
  return server;
}

