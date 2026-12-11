import fs from 'node:fs/promises';
import path from 'node:path';
import { PermissionFlagsBits } from 'discord.js';
import { sendGuildLog } from '../../utils/log.js';

const maxReferenceImages = 4;
const maxImageBytes = 4 * 1024 * 1024;
const fallbackVisionModel = 'qwen/qwen3.8-27b';

function ratImageDirectory(guildId) {
  const dataDirectory = path.resolve(process.env.RAILWAY_VOLUME_MOUNT_PATH || 'data');
  return path.join(dataDirectory, 'rat-images', guildId);
}

function extensionForAttachment(attachment) {
  const fromName = path.extname(attachment.name || '').toLowerCase();
  if (['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(fromName)) {
    return fromName === '.jpeg' ? '.jpg' : fromName;
  }
  if (attachment.contentType?.includes('jpeg')) return '.jpg';
  if (attachment.contentType?.includes('png')) return '.png';
  if (attachment.contentType?.includes('webp')) return '.webp';
  if (attachment.contentType?.includes('gif')) return '.gif';
  return null;
}

async function downloadImage(url, filePath) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Görsel indirilemedi (HTTP ${response.status}).`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > maxImageBytes) throw new Error('Her görsel en fazla 4 MB olabilir.');
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, bytes);
}

export async function saveRatReference(guildId, attachment) {
  const extension = extensionForAttachment(attachment);
  if (!extension) throw new Error('JPEG, PNG, WEBP veya GIF biçiminde bir görsel yükle.');
  if (attachment.size > maxImageBytes) throw new Error('Her görsel en fazla 4 MB olabilir.');

  const fileName = `${Date.now()}-${Math.random().toString(36).slice(2)}${extension}`;
  const filePath = path.join(ratImageDirectory(guildId), fileName);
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

function comparisonContent(referenceImages, candidateImage) {
  const content = [{
    type: 'text',
    text: `Karşılaştırma için ${referenceImages.length} referans görseli ve son sırada 1 aday görsel verildi. Aday görselin referanslardan biriyle aynı veya açıkça eşleşen görsel olup olmadığını belirle. Yalnızca JSON döndür: {"matches":[{"index":1,"matched":false,"confidence":0,"reason":"kısa Türkçe açıklama"}]}. Her referans için index sırasıyla bir sonuç üret.`
  }];
  for (const reference of referenceImages) {
    content.push({ type: 'image_url', image_url: { url: reference } });
  }
  content.push({ type: 'image_url', image_url: { url: candidateImage } });
  return content;
}

async function requestImageComparison(client, referenceImages, candidateImage, model) {
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${client.config.groq.apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: 300,
      response_format: { type: 'json_object' },
      messages: [{
        role: 'user',
        content: comparisonContent(referenceImages, candidateImage)
      }]
    })
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const error = new Error(
      body.error?.message || `Groq görsel incelemesi başarısız oldu (HTTP ${response.status}).`
    );
    error.status = response.status;
    error.code = body.error?.code;
    throw error;
  }

  const result = await response.json();
  const text = result.choices?.[0]?.message?.content || '';
  return JSON.parse(text);
}

export async function compareRatImages(client, guildId, incomingPath) {
  if (!client.config.groq.apiKey) throw new Error('Groq API anahtarı tanımlı değil.');

  const references = client.db.getRatReferences(guildId);
  if (!references.length) throw new Error('Bu sunucu için referans görsel eklenmemiş.');
  if (references.length > maxReferenceImages) {
    throw new Error(`En fazla ${maxReferenceImages} referans görsel kullanılabilir. /rat clear ile eski görselleri temizle.`);
  }

  const candidateImage = await imageDataUrl(incomingPath);
  const referenceData = [];
  for (const reference of references) {
    referenceData.push(await imageDataUrl(reference.file_path));
  }

  const configuredModel = client.config.groq.model || fallbackVisionModel;
  const models = configuredModel === fallbackVisionModel
    ? [configuredModel]
    : [configuredModel, fallbackVisionModel];
  const comparisons = [];

  for (let offset = 0; offset < referenceData.length; offset += 2) {
    const batch = referenceData.slice(offset, offset + 2);
    let result;
    let lastError;
    for (const model of models) {
      try {
        result = await requestImageComparison(client, batch, candidateImage, model);
        break;
      } catch (error) {
        lastError = error;
        const modelNotFound = error.status === 404 || error.code === 'model_not_found';
        if (!modelNotFound || model === fallbackVisionModel) throw error;
        console.warn(`[VEXORYN RAT] Groq modeli kullanılamıyor; ${fallbackVisionModel} deneniyor.`);
      }
    }

    if (!result) throw lastError || new Error('Groq görsel karşılaştırması sonuç döndürmedi.');
    if (!Array.isArray(result.matches) || result.matches.length !== batch.length) {
      throw new Error('Groq geçerli görsel karşılaştırma sonucu döndürmedi.');
    }
    comparisons.push(...result.matches);
  }

  const match = comparisons.find((comparison) => comparison.matched === true);
  return {
    matched: Boolean(match),
    confidence: Number(match?.confidence) || 0,
    reason: String(match?.reason || 'Referans görsellerle eşleşme bulunmadı.')
  };
}

async function createSingleUseInvite(guild, channel) {
  const inviteChannel = channel?.isTextBased() ? channel : guild.systemChannel;
  if (!inviteChannel?.createInvite) return null;
  const invite = await inviteChannel.createInvite({
    maxAge: 0,
    maxUses: 1,
    unique: true,
    reason: 'VEXORYN RAT koruması için tek kullanımlık yeniden giriş daveti'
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
    const count = client.db.addRatStrike(message.guild.id, message.author.id);
    await handleStrike(message.member, count, client, 'RAT kanalına metin gönderildi.');
    return true;
  }
  if (message.attachments.size !== 1) {
    await message.delete().catch(() => {});
    const count = client.db.addRatStrike(message.guild.id, message.author.id);
    await handleStrike(message.member, count, client, 'Tek mesajda birden fazla dosya gönderildi.');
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
      const channel = message.guild.channels.cache.get(settings.rat_channel_id);
      const inviteUrl = await createSingleUseInvite(message.guild, channel).catch(() => null);
      let kickError = null;
      if (message.guild.members.me?.permissions.has(PermissionFlagsBits.KickMembers)) {
        await message.member.kick('VEXORYN RAT: Referans görsel eşleşmesi').catch(error => {
          kickError = error;
        });
      } else {
        kickError = new Error('Botta üyeleri atma izni yok.');
      }
      if (kickError) {
        await sendGuildLog(client, message.guild, 'RAT kick işlemi başarısız', `${message.author.tag} için atma işlemi başarısız oldu: ${kickError.message}`, 0xE7B45E);
      }
      const dmSent = await dmUser(
        message.member,
        kickError
          ? `Gönderdiğin görsel güvenlik referanslarımızdan biriyle eşleşti. Hesabının ele geçirilmiş olabileceğinden şüpheleniyoruz; ancak bot seni sunucudan çıkaramadı. Lütfen hemen bir yetkiliyle iletişime geç.${inviteUrl ? ` Tek kullanımlık tekrar giriş daveti: ${inviteUrl}` : ''}`
          : `Sunucudan çıkarıldın. Gönderdiğin görsel güvenlik referanslarımızdan biriyle eşleşti. Hesabının ele geçirilmiş olabileceğinden şüpheleniyoruz.${inviteUrl ? ` Tekrar katılmak için tek kullanımlık davetin: ${inviteUrl}` : ' Tekrar katılmak için sunucu yetkilileriyle iletişime geç.'}`
      );
      if (!dmSent) {
        await sendGuildLog(client, message.guild, 'RAT DM gönderilemedi', `${message.author.tag} kullanıcısına özel mesaj iletilemedi.`, 0xE7B45E);
      }
      await sendGuildLog(
        client,
        message.guild,
        'RAT koruması tetiklendi',
        `${message.author.tag} referans görselle eşleşen görsel gönderdi.\nNeden: ${result.reason}\nGüven: %${result.confidence}`,
        0xE54C4C
      );
      return true;
    }

    await message.delete().catch(() => {});
    const count = client.db.addRatStrike(message.guild.id, message.author.id);
    await handleStrike(message.member, count, client, `Görsel referanslarla eşleşmedi. ${result.reason}`);
    return true;
  } catch (error) {
    if (incomingPath) await fs.unlink(incomingPath).catch(() => {});
    await sendGuildLog(
      client,
      message.guild,
      'RAT görsel incelemesi başarısız',
      `${message.author.tag} kullanıcısının görseli incelenemedi: ${error.message}`,
      0xE7B45E
    );
    await dmUser(message.member, 'Görselini şu anda inceleyemedim. Herhangi bir ihlal kaydı veya yaptırım uygulanmadı. Lütfen daha sonra tekrar dene ya da bir yetkiliyle iletişime geç.');
    return true;
  }
}

async function handleStrike(member, count, client, reason) {
  const guild = member.guild;
  if (count >= 3) {
    if (!guild.members.me?.permissions.has(PermissionFlagsBits.BanMembers)) {
      await sendGuildLog(client, guild, 'RAT ban işlemi başarısız', 'Botta üyeleri yasaklama izni yok.', 0xE7B45E);
      await dmUser(member, 'Üçüncü RAT ihlalin kaydedildi ancak botta yasaklama izni olmadığı için işlem uygulanamadı. Lütfen bir yetkiliyle iletişime geç.');
      return;
    }
    try {
      await member.ban({ reason: `VEXORYN RAT: 3. ihlal - ${reason}` });
    } catch (error) {
      await sendGuildLog(client, guild, 'RAT ban işlemi başarısız', `${member.user.tag} yasaklanamadı: ${error.message}`, 0xE7B45E);
      await dmUser(member, 'Üçüncü RAT ihlalin kaydedildi ancak yasaklama işlemi başarısız oldu. Lütfen sunucu yetkilileriyle iletişime geç.');
      return;
    }
    await dmUser(member, 'Üçüncü RAT ihlalin nedeniyle sunucudan kalıcı olarak yasaklandın. İhlal kaydı sunucu yetkililerine iletildi.');
    await sendGuildLog(client, guild, 'RAT - Kalıcı yasaklama', `${member.user.tag} üçüncü ihlal nedeniyle yasaklandı.\nNeden: ${reason}`, 0xB91C1C);
  } else if (count === 2) {
    if (!guild.members.me?.permissions.has(PermissionFlagsBits.KickMembers)) {
      await sendGuildLog(client, guild, 'RAT kick işlemi başarısız', 'Botta üyeleri atma izni yok.', 0xE7B45E);
      await dmUser(member, 'İkinci RAT ihlalin kaydedildi ancak botta üyeleri atma izni olmadığı için işlem uygulanamadı. Lütfen bir yetkiliyle iletişime geç.');
      return;
    }
    const settings = client.db.getGuildSettings(guild.id);
    const channel = guild.channels.cache.get(settings.rat_channel_id);
    const inviteUrl = await createSingleUseInvite(guild, channel).catch(() => null);
    await dmUser(
      member,
      `RAT kanalında ikinci kez kurallara aykırı içerik gönderdiğin için sunucudan çıkarıldın. İhlal kaydı sunucu yetkililerine iletildi.${inviteUrl ? ` Tekrar katılmak için tek kullanımlık davetin: ${inviteUrl}` : ' Tekrar katılmak için sunucu yetkilileriyle iletişime geç.'}`
    );
    try {
      await member.kick(`VEXORYN RAT: İkinci ihlal - ${reason}`);
    } catch (error) {
      await sendGuildLog(client, guild, 'RAT kick işlemi başarısız', `${member.user.tag} sunucudan çıkarılamadı: ${error.message}`, 0xE7B45E);
      await dmUser(member, 'İkinci RAT ihlalin kaydedildi ancak sunucudan çıkarma işlemi başarısız oldu. Lütfen sunucu yetkilileriyle iletişime geç.');
      return;
    }
    await sendGuildLog(client, guild, 'RAT - Üye sunucudan çıkarıldı', `${member.user.tag} ikinci ihlal nedeniyle sunucudan çıkarıldı.\nNeden: ${reason}`, 0xE54C4C);
  } else {
    await dmUser(
      member,
      `RAT kanalında kurallara aykırı içerik gönderdiğin için uyarıldın. İhlal kaydı sunucu yetkililerine iletildi. Tekrarında sunucudan çıkarılabilir, sonraki ihlalde yasaklanabilirsin.\nNeden: ${reason}`
    );
    await sendGuildLog(client, guild, 'RAT - İlk uyarı', `${member.user.tag} ilk ihlal nedeniyle uyarıldı.\nNeden: ${reason}`, 0xE7B45E);
  }
}
