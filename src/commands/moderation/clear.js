import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';
import { sendGuildLog } from '../../utils/log.js';

export default {
  data: new SlashCommandBuilder().setName('clear').setDescription('Kanaldan son mesajları temizler.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption(o => o.setName('adet').setDescription('Silinecek mesaj sayısı (1-100)').setMinValue(1).setMaxValue(100).setRequired(true)),
  async execute(interaction, client) {
    const amount = interaction.options.getInteger('adet');
    if (!interaction.channel?.bulkDelete) return interaction.reply({ content: 'Bu kanalda toplu mesaj silme desteklenmiyor.', ephemeral: true });
    const deleted = await interaction.channel.bulkDelete(amount, true);
    await interaction.reply({ embeds: [elixEmbed('Mesajlar temizlendi', `**Silinen mesaj:** ${deleted.size}\n**İstenen:** ${amount}`, 0x7DD3A7)], ephemeral: true });
    await sendGuildLog(client, interaction.guild, 'Mesaj temizleme', `${interaction.user.tag} tarafından ${deleted.size} mesaj silindi.`, 0xE7B45E);
  }
};
