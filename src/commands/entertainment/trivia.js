import { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType, MessageFlags } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';

const questions = [
  { q: 'GÃ¼neÅŸ sistemindeki en bÃ¼yÃ¼k gezegen hangisidir?', a: ['DÃ¼nya', 'JÃ¼piter', 'Mars', 'VenÃ¼s'], c: 1 },
  { q: 'HTML en Ã§ok hangi amaÃ§la kullanÄ±lÄ±r?', a: ['Web sayfasÄ± yapÄ±sÄ±', 'VeritabanÄ± yÃ¶netimi', 'GÃ¶rsel dÃ¼zenleme', 'Ä°ÅŸletim sistemi'], c: 0 },
  { q: 'Bir byte kaÃ§ bittir?', a: ['4', '6', '8', '16'], c: 2 },
  { q: 'DÃ¼nyaâ€™nÄ±n doÄŸal uydusu hangisidir?', a: ['Titan', 'Ay', 'Europa', 'Phobos'], c: 1 },
  { q: 'Node.js hangi dilin Ã§alÄ±ÅŸma ortamÄ±dÄ±r?', a: ['Python', 'Java', 'JavaScript', 'C#'], c: 2 }
];

export default {
  data: new SlashCommandBuilder().setName('trivia').setDescription('KÄ±sa bir bilgi yarÄ±ÅŸmasÄ± baÅŸlatÄ±r.'),
  async execute(interaction) {
    const item = questions[Math.floor(Math.random() * questions.length)];
    const row = new ActionRowBuilder().addComponents(item.a.map((answer, index) =>
      new ButtonBuilder().setCustomId(`elix-trivia-${index}`).setLabel(answer).setStyle(ButtonStyle.Secondary)
    ));
    await interaction.reply({ embeds: [elixEmbed('VEXORYN Trivia', item.q)], components: [row], flags: MessageFlags.Ephemeral });
    const message = await interaction.fetchReply();
    const collector = message.createMessageComponentCollector({ componentType: ComponentType.Button, time: 30000, max: 1 });
    collector.on('collect', async (button) => {
      if (button.user.id !== interaction.user.id) return button.reply({ content: 'Bu yarÄ±ÅŸma komutu kullanan Ã¼yeye Ã¶zel.', flags: MessageFlags.Ephemeral });
      const chosen = Number(button.customId.split('-').at(-1));
      const correct = chosen === item.c;
      const buttons = row.components.map((component, index) => ButtonBuilder.from(component).setDisabled(true).setStyle(index === item.c ? ButtonStyle.Success : (index === chosen ? ButtonStyle.Danger : ButtonStyle.Secondary)));
      await button.update({ embeds: [elixEmbed(correct ? 'DoÄŸru cevap!' : 'Bu sefer olmadÄ±', `DoÄŸru cevap: **${item.a[item.c]}**`, correct ? 0x7DD3A7 : 0xE77A7A)], components: [new ActionRowBuilder().addComponents(buttons)] });
    });
    collector.on('end', async (collected) => {
      if (collected.size) return;
      const disabled = row.components.map(component => ButtonBuilder.from(component).setDisabled(true));
      await interaction.editReply({ embeds: [elixEmbed('SÃ¼re doldu', `DoÄŸru cevap: **${item.a[item.c]}**`, 0xE7B45E)], components: [new ActionRowBuilder().addComponents(disabled)] }).catch(() => {});
    });
  }
};

