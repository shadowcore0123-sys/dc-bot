import { Client, Collection, GatewayIntentBits, Partials } from 'discord.js';
import { config, validateConfig } from './config/index.js';
import { createDatabase } from './database/database.js';
import { loadCommands, loadEvents } from './utils/loader.js';
import { setupMusic } from './systems/music/manager.js';

async function main() {
  validateConfig();
  const db = await createDatabase();
  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.GuildVoiceStates
    ],
    partials: [Partials.Message, Partials.Channel, Partials.Reaction]
  });

  client.commands = new Collection();
  client.db = db;
  client.config = config;

  await loadCommands(client);
  await loadEvents(client);
  client.lavalink = setupMusic(client);

  const shutdown = async (signal) => {
    console.log(`\n[VEXORYN] ${signal} alındı. Kapatılıyor...`);
    client.dashboardServer?.close();
    clearInterval(client.giveawayTimer);
    for (const player of client.lavalink?.players?.values?.() || []) {
      player.audioPlayer?.stop(true);
      player.connection?.destroy();
    }
    db.close();
    client.destroy();
    process.exit(0);
  };
  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));

  await client.login(config.token);
}

main().catch((error) => {
  console.error('\n[VEXORYN] Başlatma hatası:', error.message);
  process.exitCode = 1;
});

