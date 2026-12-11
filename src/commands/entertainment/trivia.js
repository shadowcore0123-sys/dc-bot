import { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType, MessageFlags } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';

const questions = [
  { q: 'Güneş sistemindeki en büyük gezegen hangisidir?', a: ['Dünya', 'Jüpiter', 'Mars', 'Venüs'], c: 1 },
  { q: 'HTML en çok hangi amaçla kullanılır?', a: ['Web sayfası yapısı', 'Veritabanı yönetimi', 'Görsel düzenleme', 'İşletim sistemi'], c: 0 },
  { q: 'Bir byte kaç bittir?', a: ['4', '6', '8', '16'], c: 2 },
  { q: 'Dünya’nın doğal uydusu hangisidir?', a: ['Titan', 'Ay', 'Europa', 'Phobos'], c: 1 },
  { q: 'Node.js hangi dilin çalışma ortamıdır?', a: ['Python', 'Java', 'JavaScript', 'C#'], c: 2 }
];

export default {
  data: new SlashCommandBuilder().setName('trivia').setDescription('Kısa bir bilgi yarışması başlatır.'),
  async execute(interaction) {
    const item = questions[Math.floor(Math.random() * questions.length)];
    const row = new ActionRowBuilder().addComponents(item.a.map((answer, index) =>
      new ButtonBuilder().setCustomId(`elix-trivia-${index}`).setLabel(answer).setStyle(ButtonStyle.Secondary)
    ));
    await interaction.reply({ embeds: [elixEmbed('VEXORYN Trivia', item.q)], components: [row], flags: MessageFlags.Ephemeral });
    const message = await interaction.fetchReply();
    const collector = message.createMessageComponentCollector({ componentType: ComponentType.Button, time: 30000, max: 1 });
    collector.on('collect', async (button) => {
      if (button.user.id !== interaction.user.id) return button.reply({ content: 'Bu yarışma komutu kullanan üyeye özel.', flags: MessageFlags.Ephemeral });
      const chosen = Number(button.customId.split('-').at(-1));
      const correct = chosen === item.c;
      const buttons = row.components.map((component, index) => ButtonBuilder.from(component).setDisabled(true).setStyle(index === item.c ? ButtonStyle.Success : (index === chosen ? ButtonStyle.Danger : ButtonStyle.Secondary)));
      await button.update({ embeds: [elixEmbed(correct ? 'Doğru cevap!' : 'Bu sefer olmadı', `Doğru cevap: **${item.a[item.c]}**`, correct ? 0x7DD3A7 : 0xE77A7A)], components: [new ActionRowBuilder().addComponents(buttons)] });
    });
    collector.on('end', async (collected) => {
      if (collected.size) return;
      const disabled = row.components.map(component => ButtonBuilder.from(component).setDisabled(true));
      await interaction.editReply({ embeds: [elixEmbed('Süre doldu', `Doğru cevap: **${item.a[item.c]}**`, 0xE7B45E)], components: [new ActionRowBuilder().addComponents(disabled)] }).catch(() => {});
    });
  }
};

