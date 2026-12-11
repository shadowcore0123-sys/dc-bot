import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function walk(folder) {
  const entries = await fs.readdir(folder, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) files.push(...await walk(full));
    else if (entry.isFile() && entry.name.endsWith('.js')) files.push(full);
  }
  return files;
}

export async function loadCommands(client) {
  const files = await walk(path.join(root, 'commands'));
  for (const file of files) {
    const command = (await import(pathToFileURL(file).href)).default;
    if (!command?.data?.name || typeof command.execute !== 'function') continue;
    client.commands.set(command.data.name, command);
  }
  console.log(`[VEXORYN] ${client.commands.size} komut yüklendi.`);
}

export async function loadEvents(client) {
  const files = await walk(path.join(root, 'events'));
  for (const file of files) {
    const event = (await import(pathToFileURL(file).href)).default;
    if (!event?.name || typeof event.execute !== 'function') continue;
    const handler = (...args) => event.execute(...args, client);
    if (event.once) client.once(event.name, handler);
    else client.on(event.name, handler);
  }
  console.log(`[VEXORYN] ${files.length} event yüklendi.`);
}
