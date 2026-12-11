import { unlink } from 'node:fs/promises';
import { SlashCommandBuilder, PermissionFlagsBits, ChannelType } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';
import { saveRatReference } from '../../systems/security/rat.js';

export default {
  data: new SlashCommandBuilder()
    .setName('rat').setDescription('RAT görsel doğrulama korumasını yönetir.')
    .addSubcommand(sub => sub
      .setName('setup')
      .setDescription('RAT doğrulama kanalını ayarlar.')
      .addChannelOption(option => option.setName('kanal').setDescription('Yalnızca görsel yükleme kanalı').addChannelTypes(ChannelType.GuildText).setRequired(true))
      .addBooleanOption(option => option.setName('enabled').setDescription('Koruma açık mı?').setRequired(true)))
    .addSubcommand(sub => sub
      .setName('baseline')
      .setDescription('En fazla dört referans görsel ekler.')
      .addAttachmentOption(option => option.setName('gorsel1').setDescription('İlk referans görsel (zorunlu)').setRequired(true))
      .addAttachmentOption(option => option.setName('gorsel2').setDescription('İkinci referans görsel').setRequired(false))
      .addAttachmentOption(option => option.setName('gorsel3').setDescription('Üçüncü referans görsel').setRequired(false))
      .addAttachmentOption(option => option.setName('gorsel4').setDescription('Dördüncü referans görsel').setRequired(false)))
    .addSubcommand(sub => sub.setName('status').setDescription('RAT korumasının durumunu gösterir.'))
    .addSubcommand(sub => sub.setName('clear').setDescription('Tüm referans görsellerini siler.'))
    .addSubcommand(sub => sub
      .setName('reset')
      .setDescription('Bir üyenin RAT ihlal sayısını sıfırlar.')
      .addUserOption(option => option.setName('uye').setDescription('İhlal sayısı sıfırlanacak üye').setRequired(true))),
  async execute(interaction, client) {
    await interaction.deferReply({ ephemeral: true });
    const sub = interaction.options.getSubcommand();
    const settings = client.db.getGuildSettings(interaction.guildId);
    const isOwner = client.config.ownerId === interaction.user.id;
    const canManageGuild = interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild);
    if (!isOwner && !canManageGuild) {
      return interaction.editReply('Bu komutu yalnızca bot sahibi veya sunucu yönetme yetkisi olanlar kullanabilir.');
    }

    if (sub === 'setup') {
      const channel = interaction.options.getChannel('kanal');
      const enabled = interaction.options.getBoolean('enabled');
      if (enabled && !client.db.getRatReferences(interaction.guildId).length) {
        return interaction.editReply('RAT korumasını açmadan önce en az bir referans görsel ekle.');
      }
      client.db.updateGuildSettings(interaction.guildId, {
        rat_channel_id: channel.id,
        rat_protection: enabled ? 1 : 0
      });
      client.db.addSecurityEvent(
        interaction.guildId,
        'RAT koruması güncellendi',
        `${interaction.user.tag} RAT korumasını ${enabled ? 'açtı' : 'kapattı'} ve kanalı #${channel.name} olarak ayarladı.`,
        0xA78BFA
      );
      return interaction.editReply({
        embeds: [elixEmbed('RAT koruması güncellendi', `**Kanal:** ${channel}\n**Durum:** ${enabled ? 'AÇIK' : 'KAPALI'}`, 0x7DD3A7)]
      });
    }

    if (sub === 'baseline') {
      if (!client.config.groq.apiKey) {
        return interaction.editReply({ embeds: [elixEmbed('Groq yapılandırması eksik', 'Railway Variables bölümüne GROQ_API_KEY ekle.', 0xE54C4C)] });
      }
      const currentReferences = client.db.getRatReferences(interaction.guildId);
      const attachments = ['gorsel1', 'gorsel2', 'gorsel3', 'gorsel4']
        .map(name => interaction.options.getAttachment(name))
        .filter(Boolean);
      if (currentReferences.length + attachments.length > 4) {
        return interaction.editReply('Bu sunucu için toplam dört referans görsel sınırı var. Önce `/rat clear` ile eski görselleri kaldır.');
      }

      const savedFiles = [];
      try {
        for (const attachment of attachments) {
          const filePath = await saveRatReference(interaction.guildId, attachment);
          savedFiles.push({ filePath, name: attachment.name });
        }
        for (const savedFile of savedFiles) {
          client.db.addRatReference(interaction.guildId, savedFile.filePath, savedFile.name);
        }
        client.db.addSecurityEvent(
          interaction.guildId,
          'RAT referans görselleri eklendi',
          `${interaction.user.tag} ${savedFiles.length} referans görsel ekledi.`,
          0xA78BFA
        );
      } catch (error) {
        for (const savedFile of savedFiles) {
          await unlink(savedFile.filePath).catch(() => {});
        }
        return interaction.editReply(`Referans görselleri kaydedilemedi: ${error.message}`);
      }
      return interaction.editReply({
        embeds: [elixEmbed('Referans görselleri eklendi', `${savedFiles.length} görsel kaydedildi.\nToplam: **${client.db.getRatReferences(interaction.guildId).length}/4**`, 0x7DD3A7)]
      });
    }

    if (sub === 'clear') {
      const references = client.db.getRatReferences(interaction.guildId);
      for (const reference of references) {
        await unlink(reference.file_path).catch(() => {});
      }
      client.db.clearRatReferences(interaction.guildId);
      client.db.addSecurityEvent(interaction.guildId, 'RAT referans görselleri temizlendi', `${interaction.user.tag} tüm referans görsellerini kaldırdı.`, 0xE7B45E);
      return interaction.editReply({ embeds: [elixEmbed('Referans görselleri temizlendi', 'Tüm referans görselleri kaldırıldı.', 0x7DD3A7)] });
    }

    if (sub === 'reset') {
      const user = interaction.options.getUser('uye');
      client.db.resetRatStrike(interaction.guildId, user.id);
      client.db.addSecurityEvent(interaction.guildId, 'RAT ihlal sayısı sıfırlandı', `${interaction.user.tag}, ${user.tag} üyesinin ihlal sayısını sıfırladı.`, 0xA78BFA);
      return interaction.editReply({ embeds: [elixEmbed('İhlal sayısı sıfırlandı', `${user} için RAT ihlal sayısı sıfırlandı.`, 0x7DD3A7)] });
    }

    const references = client.db.getRatReferences(interaction.guildId);
    return interaction.editReply({
      embeds: [elixEmbed('RAT Koruma Durumu',
        `**Durum:** ${settings.rat_protection ? 'AÇIK' : 'KAPALI'}\n**Kanal:** ${settings.rat_channel_id ? `<#${settings.rat_channel_id}>` : 'Ayarlanmamış'}\n**Referans görsel:** ${references.length}\n**Groq API:** ${client.config.groq.apiKey ? 'Tanımlı' : 'Eksik'}\n**Model:** ${client.config.groq.model}`)]
    });
  }
};
