import { unlink } from 'node:fs/promises';
import { SlashCommandBuilder, PermissionFlagsBits, ChannelType } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';
import { saveRatReference } from '../../systems/security/rat.js';

export default {
  data: new SlashCommandBuilder()
    .setName('rat').setDescription('RAT görsel doğrulama korumasını yönetir.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(sub => sub
      .setName('setup')
      .setDescription('RAT doğrulama kanalını ayarlar.')
      .addChannelOption(option => option.setName('kanal').setDescription('Yalnızca görsel yükleme kanalı').addChannelTypes(ChannelType.GuildText).setRequired(true))
      .addBooleanOption(option => option.setName('enabled').setDescription('Koruma açık mı?').setRequired(true)))
    .addSubcommand(sub => sub
      .setName('baseline')
      .setDescription('Referans görsel ekler.')
      .addAttachmentOption(option => option.setName('gorsel').setDescription('Referans görsel').setRequired(true)))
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

    if (sub === 'setup') {
      const channel = interaction.options.getChannel('kanal');
      const enabled = interaction.options.getBoolean('enabled');
      client.db.updateGuildSettings(interaction.guildId, {
        rat_channel_id: channel.id,
        rat_protection: enabled ? 1 : 0
      });
      return interaction.editReply({
        embeds: [elixEmbed('RAT koruması güncellendi', `**Kanal:** ${channel}\n**Durum:** ${enabled ? 'AÇIK' : 'KAPALI'}`, 0x7DD3A7)]
      });
    }

    if (sub === 'baseline') {
      if (!client.config.groq.apiKey) {
        return interaction.editReply({ embeds: [elixEmbed('Groq yapılandırması eksik', '.env dosyasına GROQ_API_KEY ekle.', 0xE54C4C)] });
      }
      const attachment = interaction.options.getAttachment('gorsel');
      const filePath = await saveRatReference(interaction.guildId, attachment);
      client.db.addRatReference(interaction.guildId, filePath, attachment.name);
      return interaction.editReply({
        embeds: [elixEmbed('Referans görseli eklendi', `${attachment.name} referans olarak kaydedildi.\nToplam: **${client.db.getRatReferences(interaction.guildId).length}**`, 0x7DD3A7)]
      });
    }

    if (sub === 'clear') {
      const references = client.db.getRatReferences(interaction.guildId);
      for (const reference of references) {
        await unlink(reference.file_path).catch(() => {});
      }
      client.db.clearRatReferences(interaction.guildId);
      return interaction.editReply({ embeds: [elixEmbed('Referans görselleri temizlendi', 'Tüm referans görselleri kaldırıldı.', 0x7DD3A7)] });
    }

    if (sub === 'reset') {
      const user = interaction.options.getUser('uye');
      client.db.resetRatStrike(interaction.guildId, user.id);
      return interaction.editReply({ embeds: [elixEmbed('İhlal sayısı sıfırlandı', `${user} için RAT ihlal sayısı sıfırlandı.`, 0x7DD3A7)] });
    }

    const references = client.db.getRatReferences(interaction.guildId);
    return interaction.editReply({
      embeds: [elixEmbed('RAT Koruma Durumu',
        `**Durum:** ${settings.rat_protection ? 'AÇIK' : 'KAPALI'}\n**Kanal:** ${settings.rat_channel_id ? `<#${settings.rat_channel_id}>` : 'Ayarlanmamış'}\n**Referans görsel:** ${references.length}\n**Groq API:** ${client.config.groq.apiKey ? 'Tanımlı' : 'Eksik'}\n**Model:** ${client.config.groq.model}`)]
    });
  }
};
