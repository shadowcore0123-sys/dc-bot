import { SlashCommandBuilder, PermissionFlagsBits, ChannelType } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';

export default {
  data: new SlashCommandBuilder()
    .setName('security').setDescription('VEXORYN güvenlik modüllerini yönetir.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(sub => sub.setName('status').setDescription('Güvenlik ayarlarının durumunu gösterir.'))
    .addSubcommand(sub => sub.setName('antispam').setDescription('Anti-Spam korumasını açar veya kapatır.')
      .addBooleanOption(option => option.setName('enabled').setDescription('Koruma açık mı?').setRequired(true)))
    .addSubcommand(sub => sub.setName('links').setDescription('Discord davet bağlantısı filtresini açar veya kapatır.')
      .addBooleanOption(option => option.setName('enabled').setDescription('Filtre açık mı?').setRequired(true)))
    .addSubcommand(sub => sub.setName('raid').setDescription('Katılım dalgası uyarılarını açar veya kapatır.')
      .addBooleanOption(option => option.setName('enabled').setDescription('Koruma açık mı?').setRequired(true)))
    .addSubcommand(sub => sub.setName('log').setDescription('Güvenlik ve moderasyon kayıt kanalını ayarlar.')
      .addChannelOption(option => option.setName('kanal').setDescription('Kayıtların gönderileceği metin kanalı').addChannelTypes(ChannelType.GuildText).setRequired(true))),
  async execute(interaction, client) {
    const sub = interaction.options.getSubcommand();
    const settings = client.db.getGuildSettings(interaction.guildId);
    if (sub === 'status') {
      const status = (value) => value ? 'AÇIK' : 'KAPALI';
      return interaction.reply({ embeds: [elixEmbed('Security Center',
        `**Anti-Spam:** ${status(settings.anti_spam)}\n**Davet filtresi:** ${status(settings.link_filter)}\n**Katılım dalgası uyarısı:** ${status(settings.raid_protection)}\n**Log kanalı:** ${settings.log_channel_id ? `<#${settings.log_channel_id}>` : 'Ayarlanmamış'}`)] });
    }
    if (sub === 'log') {
      const channel = interaction.options.getChannel('kanal');
      client.db.updateGuildSettings(interaction.guildId, { log_channel_id: channel.id });
      client.db.addSecurityEvent(
        interaction.guildId,
        'Log kanalı güncellendi',
        `${interaction.user.tag} kayıt kanalını #${channel.name} olarak ayarladı.`,
        0xA78BFA
      );
      return interaction.reply({ embeds: [elixEmbed('Log kanalı ayarlandı', `Kayıtlar artık ${channel} kanalına gönderilecek.`, 0x7DD3A7)], ephemeral: true });
    }
    const enabled = interaction.options.getBoolean('enabled');
    const column = { antispam: 'anti_spam', links: 'link_filter', raid: 'raid_protection' }[sub];
    client.db.updateGuildSettings(interaction.guildId, { [column]: enabled ? 1 : 0 });
    client.db.addSecurityEvent(
      interaction.guildId,
      'Güvenlik ayarı güncellendi',
      `${interaction.user.tag}, ${sub} korumasını ${enabled ? 'açtı' : 'kapattı'}.`,
      0xA78BFA
    );
    return interaction.reply({ embeds: [elixEmbed('Güvenlik ayarı güncellendi', `**${sub}** koruması ${enabled ? 'açıldı' : 'kapatıldı'}.`, 0x7DD3A7)], ephemeral: true });
  }
};
