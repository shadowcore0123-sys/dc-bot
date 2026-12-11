import fs from 'node:fs/promises';
import path from 'node:path';
import { PermissionFlagsBits } from 'discord.js';
import { sendGuildLog } from '../../utils/log.js';

function extensionForAttachment(attachment) {
  const fromName = path.extname(attachment.name || '').toLowerCase();
  if (['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(fromName)) return fromName === '.jpeg' ? '.jpg' : fromName;
  if (attachment.contentType?.includes('jpeg')) return '.jpg';
  if (attachment.contentType?.includes('png')) return '.png';
  if (attachment.contentType?.includes('webp')) return '.webp';
  if (attachment.contentType?.includes('gif')) return '.gif';
  return null;
}

async function downloadImage(url, filePath) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`GÃ¶rsel indirilemedi (${response.status})`);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, Buffer.from(await response.arrayBuffer()));
}

export async function saveRatReference(guildId, attachment) {
  const extension = extensionForAttachment(attachment);
  if (!extension) throw new Error('Desteklenen gÃ¶rsel biÃ§imi JPEG, PNG, WEBP veya GIF olmalÄ±dÄ±r.');
  if (attachment.size > 10 * 1024 * 1024) throw new Error('GÃ¶rsel 10 MB sÄ±nÄ±rÄ±nÄ± aÅŸamaz.');

  const fileName = `${Date.now()}-${Math.random().toString(36).slice(2)}${extension}`;
  const filePath = path.resolve('data', 'rat-images', guildId, fileName);
  await downloadImage(attachment.url, filePath);
  return filePath;
}

async function imageDataUrl(filePath) {
  const bytes = await fs.readFile(filePath);
  const extension = path.extname(filePath).toLowerCase();
  const mime = extension === '.jpg' ? 'image/jpeg'
    : extension === '.png' ? 'image/png'
    : extension === '.webp' ? 'image/webp'
    : 'image/gif';
  return `data:${mime};base64,${bytes.toString('base64')}`;
}

export async function compareRatImages(client, guildId, incomingPath) {
  if (!client.config.groq.apiKey) {
    throw new Error('GROQ_API_KEY tanÄ±mlÄ± deÄŸil.');
  }

  const references = client.db.getRatReferences(guildId);
  if (!references.length) {
    throw new Error('Bu sunucu iÃ§in referans gÃ¶rseli ayarlanmamÄ±ÅŸ.');
  }

  const content = [{
    type: 'text',
    text: 'Ä°lk gÃ¶rseller yetkili tarafÄ±ndan belirlenmiÅŸ gÃ¼venli/referans gÃ¶rselleridir. Son gÃ¶rsel gÃ¶nderilen ÅŸÃ¼pheli gÃ¶rseldir. Son gÃ¶rsel referans gÃ¶rsellerden biriyle kiÅŸi, nesne veya benzersiz gÃ¶rsel olarak anlamlÄ± derecede eÅŸleÅŸiyorsa matched=true de. Sadece JSON dÃ¶ndÃ¼r: {"matched":true|false,"confidence":0-100,"reason":"kÄ±sa TÃ¼rkÃ§e aÃ§Ä±klama"}'
  }];

  for (const reference of references) {
    content.push({ type: 'image_url', image_url: { url: await imageDataUrl(reference.file_path) } });
  }
  content.push({ type: 'image_url', image_url: { url: await imageDataUrl(incomingPath) } });

  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${client.config.groq.apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: client.config.groq.model,
      temperature: 0,
      max_tokens: 180,
      messages: [{ role: 'user', content }]
    })
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Groq API hatasÄ± (${response.status}): ${text.slice(0, 300)}`);
  }

  const result = await response.json();
  const text = result.choices?.[0]?.message?.content || '';
  const jsonText = text.match(/\{[\s\S]*\}/)?.[0];
  if (!jsonText) throw new Error('Groq geÃ§erli JSON dÃ¶ndÃ¼rmedi.');
  const parsed = JSON.parse(jsonText);
  return {
    matched: parsed.matched === true,
    confidence: Number(parsed.confidence) || 0,
    reason: String(parsed.reason || 'GÃ¶rsel karÅŸÄ±laÅŸtÄ±rma sonucu.')
  };
}

async function createSingleUseInvite(guild, channel) {
  const inviteChannel = channel?.isTextBased() ? channel : guild.systemChannel;
  if (!inviteChannel?.createInvite) return null;
  const invite = await inviteChannel.createInvite({
    maxAge: 0,
    maxUses: 1,
    unique: true,
    reason: 'VEXORYN RAT korumasÄ± nedeniyle yeniden giriÅŸ daveti'
  });
  return invite.url;
}

async function dmUser(member, text) {
  try {
    await member.send(text);
    return true;
  } catch {
    return false;
  }
}

export async function inspectRatMessage(message, client) {
  if (!message.guild || message.author.bot || !message.member) return false;
  const settings = client.db.getGuildSettings(message.guild.id);
  if (!settings.rat_protection || !settings.rat_channel_id) return false;
  if (message.channel.id !== settings.rat_channel_id) return false;
  if (!message.attachments.size) {
    await message.delete().catch(() => {});
    await dmUser(message.member, 'VEXORYN RAT doÄŸrulamasÄ±: Bu kanala yalnÄ±zca istenen gÃ¶rseli yÃ¼klemen gerekiyor. YazÄ± veya dosya gÃ¶ndermek gÃ¼venlik kanalÄ±nÄ± rahatsÄ±z ediyor.');
    const count = client.db.addRatStrike(message.guild.id, message.author.id);
    await handleStrike(message.member, count, client, 'Metin veya gÃ¶rsel dÄ±ÅŸÄ± dosya gÃ¶nderildi.');
    return true;
  }

  const attachment = [...message.attachments.values()][0];
  let incomingPath;
  try {
    incomingPath = await saveRatReference(message.guild.id, attachment);
    const result = await compareRatImages(client, message.guild.id, incomingPath);
    await fs.unlink(incomingPath).catch(() => {});

    if (result.matched) {
      await message.delete().catch(() => {});
      const settings = client.db.getGuildSettings(message.guild.id);
      const channel = message.guild.channels.cache.get(settings.rat_channel_id);
      const inviteUrl = await createSingleUseInvite(message.guild, channel).catch(() => null);
      await dmUser(message.member, `Sunucudan Ã§Ä±karÄ±ldÄ±n. GÃ¶nderdiÄŸin gÃ¶rsel referans gÃ¶rsellerle eÅŸleÅŸtiÄŸi iÃ§in hesabÄ±nÄ±n Ã§alÄ±nmÄ±ÅŸ olabileceÄŸi ÅŸÃ¼pheli.${inviteUrl ? ` Tekrar giriÅŸ istersen tek kullanÄ±mlÄ±k davet: ${inviteUrl}` : ' Tekrar giriÅŸ iÃ§in yetkiliyle iletiÅŸime geÃ§.'}`);
      await message.member.kick('VEXORYN RAT: Referans gÃ¶rsel eÅŸleÅŸmesi').catch(() => {});
      await sendGuildLog(client, message.guild, 'RAT korumasÄ± tetiklendi', `${message.author.tag} referans gÃ¶rselle eÅŸleÅŸen gÃ¶rsel gÃ¶nderdi. KullanÄ±cÄ± atÄ±ldÄ±.\nNeden: ${result.reason}\nGÃ¼ven: %${result.confidence}`, 0xE54C4C);
      return true;
    }

    await message.delete().catch(() => {});
    const count = client.db.addRatStrike(message.guild.id, message.author.id);
    await handleStrike(message.member, count, client, `Referans gÃ¶rsellerle eÅŸleÅŸmeyen gÃ¶rsel gÃ¶nderildi. ${result.reason}`);
    return true;
  } catch (error) {
    await fs.unlink(incomingPath).catch(() => {});
    await sendGuildLog(client, message.guild, 'RAT doÄŸrulama hatasÄ±', `${message.author.tag} gÃ¶nderiminin incelenmesi baÅŸarÄ±sÄ±z oldu: ${error.message}`, 0xE7B45E);
    await dmUser(message.member, `VEXORYN gÃ¶rselini inceleyemedi: ${error.message}`);
    return true;
  }
}

async function handleStrike(member, count, client, reason) {
  await messageDeleteAndWarn(member, count, client, reason);
}

async function messageDeleteAndWarn(member, count, client, reason) {
  const guild = member.guild;
  if (count >= 3) {
    if (guild.members.me?.permissions.has(PermissionFlagsBits.BanMembers)) {
      await member.ban({ reason: `VEXORYN RAT: 3. ihlal - ${reason}` }).catch(() => {});
    }
    await dmUser(member, 'Bu yaptÄ±ÄŸÄ±n siciline iÅŸlendi. VEXORYN RAT kurallarÄ±nÄ± tekrar tekrar ihlal ettiÄŸin iÃ§in sunucudan kalÄ±cÄ± olarak yasaklandÄ±n.');
    await sendGuildLog(client, guild, 'RAT - KalÄ±cÄ± ban', `${member.user.tag} 3. ihlal nedeniyle banlandÄ±.\nNeden: ${reason}`, 0xB91C1C);
  } else if (count === 2) {
    if (guild.members.me?.permissions.has(PermissionFlagsBits.KickMembers)) {
      const settings = client.db.getGuildSettings(guild.id);
      const channel = guild.channels.cache.get(settings.rat_channel_id);
      const inviteUrl = await createSingleUseInvite(guild, channel).catch(() => null);
      await dmUser(member, `RAT kanalÄ±nÄ± gereksiz mesajlarla rahatsÄ±z ettiÄŸin iÃ§in sunucudan Ã§Ä±karÄ±ldÄ±n. Bu yaptÄ±ÄŸÄ±n siciline iÅŸlendi. Tekrar giriÅŸ istersen${inviteUrl ? `: ${inviteUrl}` : ' kayÄ±tlÄ± yetkiliyle iletiÅŸime geÃ§.'}\nÄ°kinci ihlal.`);
      await member.kick(`VEXORYN RAT: 2. ihlal - ${reason}`).catch(() => {});
      await sendGuildLog(client, guild, 'RAT - Kick', `${member.user.tag} 2. ihlal nedeniyle atÄ±ldÄ±.\nNeden: ${reason}`, 0xE54C4C);
    }
  } else {
    await dmUser(member, `RAT kanalÄ±nda gereksiz veya yanlÄ±ÅŸ gÃ¶rsel gÃ¶nderdiÄŸin iÃ§in uyarÄ±ldÄ±n. Bu yaptÄ±ÄŸÄ±n siciline iÅŸlendi. Bir sonraki ihlalde sunucudan Ã§Ä±karÄ±lacaksÄ±n.\nNeden: ${reason}`);
    await sendGuildLog(client, guild, 'RAT - Ä°lk uyarÄ±', `${member.user.tag} 1. ihlal nedeniyle uyarÄ±ldÄ±.\nNeden: ${reason}`, 0xE7B45E);
  }
}

