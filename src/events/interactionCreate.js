import { Events, MessageFlags } from 'discord.js';
import { errorEmbed } from '../utils/embeds.js';

export default {
  name: Events.InteractionCreate,
  async execute(interaction, client) {
    if (!interaction.isChatInputCommand()) return;
    const command = client.commands.get(interaction.commandName);
    if (!command) return;

    try {
      await command.execute(interaction, client);
    } catch (error) {
      console.error(`[VEXORYN] /${interaction.commandName}:`, error);
      const payload = { embeds: [errorEmbed('Komut Ã§alÄ±ÅŸtÄ±rÄ±lÄ±rken beklenmeyen bir hata oluÅŸtu. Bot konsolundaki hata kaydÄ±nÄ± kontrol et.')] , flags: MessageFlags.Ephemeral };
      if (interaction.deferred || interaction.replied) await interaction.followUp(payload).catch(() => {});
      else await interaction.reply(payload).catch(() => {});
    }
  }
};

