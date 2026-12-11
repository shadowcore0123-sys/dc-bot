import { SlashCommandBuilder, PermissionFlagsBits, ChannelType } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';

export default {
  data: new SlashCommandBuilder()
    .setName('setup').setDescription('VEXORYN sunucu kanallarını ayarlar.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption(option => option.setName('log_kanali').setDescription('Moderasyon kayıt kanalı').addChannelTypes(ChannelType.GuildText).setRequired(false))
    .addChannelOption(option => option.setName('hosgeldin_kanali').setDescription('Yeni üyelerin karşılanacağı kanal').addChannelTypes(ChannelType.GuildText).setRequired(false)),
  async execute(interaction, client) {
    const log = interaction.options.getChannel('log_kanali');
    const welcome = interaction.options.getChannel('hosgeldin_kanali');
    const fields = {};
    if (log) fields.log_channel_id = log.id;
    if (welcome) fields.welcome_channel_id = welcome.id;
    if (!Object.keys(fields).length) {
      return interaction.reply({ content: 'En az bir kanal seçmelisin.', ephemeral: true });
    }
    client.db.updateGuildSettings(interaction.guildId, fields);
    client.db.addSecurityEvent(
      interaction.guildId,
      'Sunucu kanalları güncellendi',
      `${interaction.user.tag} tarafından ${Object.keys(fields).join(', ')} ayarlandı.`,
      0xA78BFA
    );
    const lines = [];
    if (log) lines.push(`**Log kanalı:** ${log}`);
    if (welcome) lines.push(`**Karşılama kanalı:** ${welcome}`);
    return interaction.reply({
      embeds: [elixEmbed('Sunucu ayarları güncellendi', lines.join('\n'), 0x7DD3A7)],
      ephemeral: true
    });
  }
};
