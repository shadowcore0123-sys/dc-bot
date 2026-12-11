import { Events } from 'discord.js';
import { inspectMessage } from '../systems/security/guard.js';
import { inspectRatMessage } from '../systems/security/rat.js';
import { awardMessageXP } from '../systems/leveling/xp.js';
import { executePrefixCommand } from '../utils/prefixCommands.js';

export default {
  name: Events.MessageCreate,
  async execute(message, client) {
    const ratHandled = await inspectRatMessage(message, client).catch((error) => {
      console.error('[VEXORYN RAT]', error.message);
      return false;
    });
    if (ratHandled) return;
    await inspectMessage(message, client).catch((error) => console.error('[VEXORYN SECURITY]', error.message));
    await awardMessageXP(message, client).catch((error) => console.error('[VEXORYN XP]', error.message));
    await executePrefixCommand(message, client).catch(async (error) => {
      console.error(`[VEXORYN] Prefix komutu başarısız:`, error);
      await message.reply('Komut çalıştırılırken bir hata oluştu. Bot konsolundaki hata kaydını kontrol et.').catch(() => {});
    });
  }
};

