import { Events, MessageFlags } from 'discord.js';
import { errorEmbed } from '../utils/embeds.js';
import { handleGiveawayButton } from '../systems/entertainment/giveaways.js';

export default {
  name: Events.InteractionCreate,
  async execute(interaction, client) {
    if (interaction.isButton() && interaction.customId.startsWith('giveaway:')) {
      try {
        await handleGiveawayButton(interaction, client);
      } catch (error) {
        console.error('[VEXORYN GIVEAWAY] Katılım işlemi başarısız:', error);
        const reply = { content: 'Çekiliş katılımı işlenemedi. Lütfen tekrar dene.', flags: MessageFlags.Ephemeral };
        if (interaction.replied || interaction.deferred) await interaction.followUp(reply).catch(() => {});
        else await interaction.reply(reply).catch(() => {});
      }
      return;
    }
    if (!interaction.isChatInputCommand()) return;
    const command = client.commands.get(interaction.commandName);
    if (!command) return;

    try {
      await command.execute(interaction, client);
    } catch (error) {
      console.error(`[VEXORYN] /${interaction.commandName}:`, error);
      const payload = { embeds: [errorEmbed('Komut çalıştırılırken beklenmeyen bir hata oluştu. Bot konsolundaki hata kaydını kontrol et.')], flags: MessageFlags.Ephemeral };
      if (interaction.deferred || interaction.replied) await interaction.followUp(payload).catch(() => {});
      else await interaction.reply(payload).catch(() => {});
    }
  }
};

