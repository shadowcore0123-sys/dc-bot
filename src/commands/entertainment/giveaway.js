import { ChannelType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { createGiveaway, finishGiveaway } from '../../systems/entertainment/giveaways.js';
import { elixEmbed } from '../../utils/embeds.js';

export default {
  data: new SlashCommandBuilder()
    .setName('giveaway')
    .setDescription('Sunucuda çekiliş başlatır veya bitirir.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(subcommand => subcommand
      .setName('start')
      .setDescription('Yeni bir çekiliş başlatır.')
      .addChannelOption(option => option
        .setName('kanal')
        .setDescription('Çekilişin yayınlanacağı kanal')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(true))
      .addStringOption(option => option
        .setName('odul')
        .setDescription('Çekiliş ödülü')
        .setMaxLength(200)
        .setRequired(true))
      .addIntegerOption(option => option
        .setName('sure_dakika')
        .setDescription('Çekiliş süresi (1-43200 dakika)')
        .setMinValue(1)
        .setMaxValue(43200)
        .setRequired(true))
      .addIntegerOption(option => option
        .setName('kazanan')
        .setDescription('Kazanan sayısı (1-20)')
        .setMinValue(1)
        .setMaxValue(20)
        .setRequired(true)))
    .addSubcommand(subcommand => subcommand
      .setName('end')
      .setDescription('Aktif bir çekilişi hemen bitirir.')
      .addStringOption(option => option
        .setName('id')
        .setDescription('Çekiliş mesajındaki ID')
        .setMaxLength(36)
        .setRequired(true))),
  async execute(interaction, client) {
    const subcommand = interaction.options.getSubcommand();
    if (subcommand === 'start') {
      const channel = interaction.options.getChannel('kanal');
      const me = interaction.guild.members.me;
      if (!channel.permissionsFor(me)?.has(PermissionFlagsBits.SendMessages | PermissionFlagsBits.EmbedLinks)) {
        return interaction.reply({
          content: 'Botun seçilen kanalda mesaj ve embed gönderme izni yok.',
          flags: MessageFlags.Ephemeral
        });
      }

      const giveaway = await createGiveaway(client, {
        guild: interaction.guild,
        channel,
        prize: interaction.options.getString('odul'),
        durationMinutes: interaction.options.getInteger('sure_dakika'),
        winnerCount: interaction.options.getInteger('kazanan'),
        createdBy: interaction.user.id
      });
      return interaction.reply({
        embeds: [elixEmbed(
          'Çekiliş başlatıldı',
          `**Ödül:** ${giveaway.prize}\n**Çekiliş ID:** \`${giveaway.id}\`\n**Kanal:** ${channel}`,
          0x72D6A4
        )],
        flags: MessageFlags.Ephemeral
      });
    }

    const result = await finishGiveaway(
      client,
      interaction.options.getString('id'),
      interaction.guildId
    );
    return interaction.reply({
      content: result.ended
        ? `Çekiliş sonlandırıldı. Katılımcı: ${result.entryCount}; kazanan: ${result.winners.length}.`
        : result.reason,
      flags: MessageFlags.Ephemeral
    });
  }
};
