import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { REST, Routes } from 'discord.js';

const token = process.env.DISCORD_TOKEN?.trim();
const clientId = process.env.CLIENT_ID?.trim();
const guildId = process.env.DEV_GUILD_ID?.trim();
if (!token || !clientId || token === 'PASTE_BOT_TOKEN_HERE') {
  console.error('Ã–nce .env dosyasÄ±nda DISCORD_TOKEN ve CLIENT_ID alanlarÄ±nÄ± doldur.');
  process.exit(1);
}

const root = path.dirname(fileURLToPath(import.meta.url));
const commandsDir = path.join(root, 'commands');
async function walk(folder) {
  const entries = await fs.readdir(folder, { withFileTypes: true });
  const found = [];
  for (const entry of entries) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) found.push(...await walk(full));
    else if (entry.name.endsWith('.js')) found.push(full);
  }
  return found;
}

const body = [];
for (const file of await walk(commandsDir)) {
  const command = (await import(pathToFileURL(file).href)).default;
  if (command?.data) body.push(command.data.toJSON());
}

const rest = new REST({ version: '10' }).setToken(token);
const route = guildId
  ? Routes.applicationGuildCommands(clientId, guildId)
  : Routes.applicationCommands(clientId);

try {
  await rest.put(route, { body });
  console.log(`[VEXORYN] ${body.length} slash komutu ${guildId ? 'test sunucusuna' : 'global olarak'} kaydedildi.`);
} catch (error) {
  console.error('[VEXORYN] Komut kaydÄ± baÅŸarÄ±sÄ±z:', error.message);
  process.exitCode = 1;
}

