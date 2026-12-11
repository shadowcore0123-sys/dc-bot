import { Events } from 'discord.js';
import { sendGuildLog } from '../utils/log.js';

export default {
  name: Events.MessageDelete,
  async execute(message, client) {
    if (!message.guild || message.author?.bot) return;
    const author = message.author?.tag || 'Bilinmeyen kullanıcı';
    const content = message.content?.slice(0, 900) || '[İçerik önbellekte bulunamadı]';
    await sendGuildLog(client, message.guild, 'Mesaj silindi', `**Kullanıcı:** ${author}\n**Kanal:** ${message.channel}\n**İçerik:** ${content}`, 0xE7B45E);
  }
};
