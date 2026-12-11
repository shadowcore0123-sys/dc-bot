import { PermissionFlagsBits } from 'discord.js';
import { sendGuildLog } from '../../utils/log.js';

const messageBuckets = new Map();
const joinBuckets = new Map();
const recentLinks = /(discord\.gg\/|discord(?:app)?\.com\/invite\/)/i;

export async function inspectMessage(message, client) {
  if (!message.guild || message.author.bot || !message.member) return;
  const settings = client.db.getGuildSettings(message.guild.id);
  const key = `${message.guild.id}:${message.author.id}`;
  const now = Date.now();
  const bucket = (messageBuckets.get(key) || []).filter((time) => now - time < 8000);
  bucket.push(now);
  messageBuckets.set(key, bucket);

  if (settings.link_filter && recentLinks.test(message.content || '')) {
    if (message.guild.members.me?.permissions.has(PermissionFlagsBits.ManageMessages)) {
      await message.delete().catch(() => {});
      await sendGuildLog(client, message.guild, 'Bağlantı filtresi', `${message.author.tag} tarafından gönderilen Discord davet bağlantısı kaldırıldı.`, 0xE7B45E);
    }
    return;
  }

  if (settings.anti_spam && bucket.length >= 6) {
    messageBuckets.set(key, []);
    if (message.guild.members.me?.permissions.has(PermissionFlagsBits.ModerateMembers)) {
      await message.member.timeout(2 * 60 * 1000, 'VEXORYN Anti-Spam: kısa sürede çok fazla mesaj').catch(() => {});
    }
    if (message.guild.members.me?.permissions.has(PermissionFlagsBits.ManageMessages)) {
      await message.delete().catch(() => {});
    }
    await sendGuildLog(client, message.guild, 'Anti-Spam tetiklendi', `${message.author.tag} kısa sürede çok sayıda mesaj gönderdi. Uygun yetki varsa 2 dakikalık zaman aşımı uygulandı.`, 0xE7B45E);
  }
}

export async function inspectJoin(member, client) {
  if (!member.guild) return;
  const settings = client.db.getGuildSettings(member.guild.id);
  await sendGuildLog(client, member.guild, 'Yeni üye', `${member.user.tag} sunucuya katıldı. Üye sayısı: **${member.guild.memberCount}**`);
  if (!settings.raid_protection) return;

  const now = Date.now();
  const joins = (joinBuckets.get(member.guild.id) || []).filter((time) => now - time < 20000);
  joins.push(now);
  joinBuckets.set(member.guild.id, joins);
  if (joins.length === 8) {
    await sendGuildLog(client, member.guild, 'Olası katılım dalgası', 'Son 20 saniyede 8 üye katıldı. Yetkililerin katılımları incelemesi önerilir.', 0xE7B45E);
  }
}

