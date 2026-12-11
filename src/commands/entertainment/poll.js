import { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';

export default {
  data: new SlashCommandBuilder().setName('poll').setDescription('İki seçenekli bir oylama oluşturur.')
    .addStringOption(o => o.setName('soru').setDescription('Oylama sorusu').setMaxLength(180).setRequired(true))
    .addStringOption(o => o.setName('secenek1').setDescription('Birinci seçenek').setMaxLength(70).setRequired(true))
    .addStringOption(o => o.setName('secenek2').setDescription('İkinci seçenek').setMaxLength(70).setRequired(true)),
  async execute(interaction) {
    const question = interaction.options.getString('soru');
    const first = interaction.options.getString('secenek1');
    const second = interaction.options.getString('secenek2');
    const votes = new Set();
    const counts = [0, 0];
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('elix-poll-0').setLabel(first).setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('elix-poll-1').setLabel(second).setStyle(ButtonStyle.Secondary)
    );
    const build = () => elixEmbed(`Oylama • ${question}`, `**1.** ${first} — **${counts[0]}** oy\n**2.** ${second} — **${counts[1]}** oy\n\nOy vermek için aşağıdaki butonları kullanın.`, 0xA78BFA);
    await interaction.reply({ embeds: [build()], components: [row] });
    const message = await interaction.fetchReply();
    const collector = message.createMessageComponentCollector({ componentType: ComponentType.Button, time: 10 * 60 * 1000 });
    collector.on('collect', async (button) => {
      if (votes.has(button.user.id)) return button.reply({ content: 'Bu oylamada zaten oy kullandın.', ephemeral: true });
      votes.add(button.user.id);
      counts[Number(button.customId.split('-').at(-1))] += 1;
      await button.update({ embeds: [build()], components: [row] });
    });
    collector.on('end', async () => {
      const disabled = new ActionRowBuilder().addComponents(row.components.map(component => ButtonBuilder.from(component).setDisabled(true)));
      await interaction.editReply({ embeds: [build().setTitle(`Oylama sona erdi • ${question}`)], components: [disabled] }).catch(() => {});
    });
  }
};
