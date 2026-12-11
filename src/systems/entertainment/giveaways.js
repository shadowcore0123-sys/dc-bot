import { randomInt, randomUUID } from 'node:crypto';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  MessageFlags
} from 'discord.js';

const entryButtonId = (id) => `giveaway:enter:${id}`;

function giveawayEmbed(giveaway, entryCount = 0) {
  return new EmbedBuilder()
    .setColor(0xA78BFA)
    .setTitle('🎉 Çekiliş')
    .setDescription(`**Ödül:** ${giveaway.prize}\n**Kazanan sayısı:** ${giveaway.winner_count}\n**Katılımcı:** ${entryCount}\n\nBitiş: <t:${Math.floor(new Date(giveaway.ends_at).getTime() / 1000)}:R>`)
    .setFooter({ text: `VEXORYN • Çekiliş #${giveaway.id}` })
    .setTimestamp(new Date(giveaway.ends_at));
}

function giveawayComponents(id, disabled = false) {
  return [new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(entryButtonId(id))
      .setLabel('Çekilişe katıl')
      .setEmoji({ name: '🎉' })
      .setStyle(ButtonStyle.Primary)
      .setDisabled(disabled)
  )];
}

export async function createGiveaway(client, { guild, channel, prize, durationMinutes, winnerCount, createdBy }) {
  const giveaway = {
    id: randomUUID(),
    guildId: guild.id,
    channelId: channel.id,
    prize: String(prize).trim(),
    winnerCount: Number(winnerCount),
    endsAt: new Date(Date.now() + Number(durationMinutes) * 60_000).toISOString(),
    createdBy
  };
  client.db.createGiveaway(giveaway);

  try {
    const stored = {
      ...giveaway,
      winner_count: giveaway.winnerCount,
      ends_at: giveaway.endsAt
    };
    const message = await channel.send({
      embeds: [giveawayEmbed(stored)],
      components: giveawayComponents(giveaway.id)
    });
    client.db.activateGiveaway(giveaway.id, message.id);
    client.db.addSecurityEvent(
      guild.id,
      'Çekiliş başlatıldı',
      `Ödül: ${giveaway.prize}\nÇekiliş ID: ${giveaway.id}\nBaşlatan kullanıcı ID: ${createdBy}`,
      0x72D6A4
    );
    return client.db.getGiveaway(giveaway.id);
  } catch (error) {
    try {
      client.db.cancelGiveaway(giveaway.id);
    } catch (cancelError) {
      console.error(`[VEXORYN GIVEAWAY] ${giveaway.id} iptal edilemedi:`, cancelError.message);
    }
    throw error;
  }
}

export async function finishGiveaway(client, giveawayId, guildId) {
  const giveaway = client.db.getGiveaway(giveawayId);
  if (!giveaway || giveaway.status !== 'active' || (guildId && giveaway.guild_id !== guildId)) {
    return { ended: false, reason: 'Çekiliş bulunamadı veya zaten sona ermiş.' };
  }

  const entries = client.db.getGiveawayEntries(giveawayId);
  const candidates = entries.map((entry) => entry.user_id);
  for (let index = candidates.length - 1; index > 0; index -= 1) {
    const other = randomInt(index + 1);
    [candidates[index], candidates[other]] = [candidates[other], candidates[index]];
  }
  const winners = candidates.slice(0, giveaway.winner_count);
  if (!client.db.endGiveaway(giveawayId, winners)) {
    return { ended: false, reason: 'Çekiliş daha önce sonlandırıldı.' };
  }
  client.db.addSecurityEvent(
    giveaway.guild_id,
    'Çekiliş sona erdi',
    `Ödül: ${giveaway.prize}\nÇekiliş ID: ${giveaway.id}\nKatılımcı: ${entries.length}\nKazanan: ${winners.join(', ') || 'Yok'}`,
    0x72D6A4
  );

  let channel = client.channels.cache.get(giveaway.channel_id);
  if (!channel) {
    try {
      channel = await client.channels.fetch(giveaway.channel_id);
    } catch (error) {
      console.error(`[VEXORYN GIVEAWAY] ${giveaway.id} kanalına erişilemedi:`, error.message);
    }
  }
  if (channel?.isTextBased()) {
    let giveawayMessage = null;
    if (giveaway.message_id) {
      try {
        giveawayMessage = await channel.messages.fetch(giveaway.message_id);
      } catch (error) {
        console.error('[VEXORYN GIVEAWAY] Çekiliş mesajı alınamadı:', error.message);
      }
    }
    if (giveawayMessage) {
      await giveawayMessage.edit({
        embeds: [giveawayEmbed({ ...giveaway, ends_at: new Date().toISOString() }, entries.length)
          .setTitle('🎉 Çekiliş sona erdi')],
        components: giveawayComponents(giveawayId, true)
      }).catch((error) => console.error('[VEXORYN GIVEAWAY] Çekiliş mesajı güncellenemedi:', error.message));
    }

    const result = winners.length
      ? `Kazanan${winners.length > 1 ? 'lar' : ''}: ${winners.map((id) => `<@${id}>`).join(', ')}`
      : 'Katılan olmadığı için kazanan seçilemedi.';
    await channel.send({
      embeds: [new EmbedBuilder()
        .setColor(winners.length ? 0x72D6A4 : 0xE7B45E)
        .setTitle('Çekiliş sonuçları')
        .setDescription(`**Ödül:** ${giveaway.prize}\n${result}`)
        .setTimestamp()],
      allowedMentions: { users: winners }
    }).catch((error) => console.error('[VEXORYN GIVEAWAY] Sonuç mesajı gönderilemedi:', error.message));
  } else {
    console.error(`[VEXORYN GIVEAWAY] ${giveaway.id} için sonuç kanalı bulunamadı veya metin kanalı değil.`);
  }

  return { ended: true, winners, entryCount: entries.length };
}

export async function handleGiveawayButton(interaction, client) {
  const [, action, giveawayId] = interaction.customId.split(':');
  if (action !== 'enter' || !giveawayId) return false;
  const giveaway = client.db.getGiveaway(giveawayId);
  if (!giveaway || giveaway.status !== 'active' || giveaway.guild_id !== interaction.guildId) {
    await interaction.reply({ content: 'Bu çekiliş artık aktif değil.', flags: MessageFlags.Ephemeral });
    return true;
  }
  if (Date.parse(giveaway.ends_at) <= Date.now()) {
    await interaction.reply({ content: 'Çekilişin süresi doldu; sonuçlar hazırlanıyor.', flags: MessageFlags.Ephemeral });
    return true;
  }

  const added = client.db.addGiveawayEntry(giveawayId, interaction.user.id);
  await interaction.reply({
    content: added ? 'Çekilişe katıldın. Bol şans!' : 'Bu çekilişe zaten katılmışsın.',
    flags: MessageFlags.Ephemeral
  });
  return true;
}

export async function processDueGiveaways(client) {
  for (const giveaway of client.db.getDueGiveaways()) {
    await finishGiveaway(client, giveaway.id).catch((error) => {
      console.error(`[VEXORYN GIVEAWAY] ${giveaway.id} sonuçlandırılamadı:`, error.message);
    });
  }
}

export async function initializeGiveaways(client) {
  await processDueGiveaways(client);
  client.giveawayTimer = setInterval(() => {
    processDueGiveaways(client).catch((error) => {
      console.error('[VEXORYN GIVEAWAY] Zamanlanmış kontrol başarısız:', error.message);
    });
  }, 15_000);
}
