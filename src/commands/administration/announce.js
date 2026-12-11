import { ChannelType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { sendGuildLog } from '../../utils/log.js';
import { elixEmbed } from '../../utils/embeds.js';

export default {
  data: new SlashCommandBuilder()
    .setName('announce')
    .setDescription('Sunucu kanalına bot üzerinden duyuru gönderir.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption(option => option
      .setName('kanal')
      .setDescription('Duyurunun gönderileceği metin kanalı')
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
      .setRequired(true))
    .addStringOption(option => option
      .setName('mesaj')
      .setDescription('Gönderilecek duyuru (en fazla 2000 karakter)')
      .setMaxLength(2000)
      .setRequired(true)),
  async execute(interaction, client) {
    const channel = interaction.options.getChannel('kanal');
    const content = interaction.options.getString('mesaj')?.trim();
    if (!content) {
      return interaction.reply({ content: 'Duyuru mesajı boş olamaz.', flags: MessageFlags.Ephemeral });
    }
    if (channel.guildId !== interaction.guildId) {
      return interaction.reply({ content: 'Yalnızca bu sunucudaki bir kanala duyuru gönderebilirsin.', flags: MessageFlags.Ephemeral });
    }
    const botMember = interaction.guild.members.me;
    if (!channel.permissionsFor(botMember)?.has(PermissionFlagsBits.SendMessages)) {
      return interaction.reply({ content: 'Botun seçilen kanala mesaj gönderme izni yok.', flags: MessageFlags.Ephemeral });
    }

    await channel.send({
      embeds: [elixEmbed('Sunucu duyurusu', content)],
      allowedMentions: { parse: [], repliedUser: false }
    });
    await sendGuildLog(
      client,
      interaction.guild,
      'Panel/komut duyurusu gönderildi',
      `${interaction.user.tag} tarafından #${channel.name} kanalına gönderildi.`,
      0xA78BFA
    );
    return interaction.reply({
      content: `Duyuru ${channel} kanalına gönderildi.`,
      flags: MessageFlags.Ephemeral
    });
  }
};
