import path from 'node:path';
import {
  SlashCommandBuilder,
  StringSelectMenuBuilder,
  ActionRowBuilder,
  ComponentType,
  AttachmentBuilder
} from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';

const pages = {
  general: {
    title: 'Genel komutlar',
    body: '`/help` - Yardım menüsü\n`/ping` - Gecikme\n`/botinfo` - Bot bilgisi\n`/serverinfo` - Sunucu bilgisi\n`/userinfo` - Üye bilgisi',
    image: 'help.png'
  },
  security: {
    title: 'Güvenlik komutları',
    body: '`/security status` - Koruma durumu\n`/security antispam` - Spam koruması\n`/security links` - Davet filtresi\n`/security raid` - Katılım dalgası\n`/rat setup` - RAT doğrulama kanalı\n`/rat baseline` - Referans görsel',
    image: 'modlogs.png'
  },
  moderation: {
    title: 'Moderasyon komutları',
    body: '`/ban` - Üyeyi yasakla\n`/kick` - Üyeyi çıkar\n`/timeout` - Zaman aşımı\n`/warn` - Uyarı ekle\n`/warnings` - Uyarı geçmişi\n`/clear` - Mesaj temizle\n`/lock` / `/unlock` - Kanal kilidi\n`/slowmode` - Yavaş mod',
    image: 'modlogs.png'
  },
  fun: {
    title: 'Eğlence komutları',
    body: '`/rank` - Seviye kartı\n`/leaderboard` - XP sıralaması\n`/trivia` - Bilgi yarışması\n`/poll` - Oylama',
    image: 'leaderboard.png'
  },
  music: {
    title: 'Müzik komutları',
    body: '`/play` - Şarkı ara veya YouTube bağlantısı aç\n`/pause` / `/resume` - Duraklat / devam et\n`/skip` - Sonraki parça\n`/queue` - Kuyruk\n`/nowplaying` - Şu an çalan\n`/volume` - Ses seviyesi\n`/loop` - Tekrar modu\n`/stop` - Oynatmayı durdur',
    image: 'help.png'
  },
  admin: {
    title: 'Yönetim komutları',
    body: '`/setup` - Log ve karşılama kanalı\n`/security` - Güvenlik ayarları\n`/rat` - Görsel güvenlik ayarları',
    image: 'serverinfo.png'
  }
};

function pagePayload(key) {
  const page = pages[key];
  const fileName = `vexoryn-${page.image}`;
  const image = new AttachmentBuilder(path.resolve('fotoraflar', page.image), { name: fileName });
  const embed = elixEmbed(`VEXORYN Help - ${page.title}`, page.body).setImage(`attachment://${fileName}`);
  return { embeds: [embed], files: [image] };
}

export default {
  data: new SlashCommandBuilder().setName('help').setDescription('VEXORYN komutlarını kategori kategori gösterir.'),
  async execute(interaction) {
    const menu = new StringSelectMenuBuilder()
      .setCustomId('vexoryn-help-category')
      .setPlaceholder('Bir kategori seç...')
      .addOptions(
        { label: 'Genel', value: 'general' },
        { label: 'Güvenlik', value: 'security' },
        { label: 'Moderasyon', value: 'moderation' },
        { label: 'Eğlence', value: 'fun' },
        { label: 'Müzik', value: 'music' },
        { label: 'Yönetim', value: 'admin' }
      );
    const row = new ActionRowBuilder().addComponents(menu);
    await interaction.reply({ ...pagePayload('general'), components: [row] });
    const message = await interaction.fetchReply();
    const collector = message.createMessageComponentCollector({ componentType: ComponentType.StringSelect, time: 120000 });
    collector.on('collect', async component => {
      if (component.user.id !== interaction.user.id) {
        await component.reply({ content: 'Bu yardım menüsünü yalnızca komutu kullanan kişi değiştirebilir.', ephemeral: true });
        return;
      }
      await component.update({ ...pagePayload(component.values[0]), components: [row] });
    });
    collector.on('end', () => interaction.editReply({ components: [] }).catch(() => {}));
  }
};
