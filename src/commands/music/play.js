import { SlashCommandBuilder, MessageFlags } from 'discord.js';
import { elixEmbed } from '../../utils/embeds.js';
import { addAndPlay, searchTrack } from '../../systems/music/manager.js';

export default {
  data: new SlashCommandBuilder()
    .setName('play')
    .setDescription('Ses kanalında müzik arar ve kuyruğa ekler.')
    .addStringOption(option => option
      .setName('arama')
      .setDescription('Şarkı adı veya YouTube bağlantısı')
      .setMaxLength(300)
      .setRequired(true)),
  async execute(interaction, client) {
    if (!client.lavalink) {
      return interaction.reply({
        content: 'Müzik modülü başlatılamadı.',
        flags: MessageFlags.Ephemeral
      });
    }
    const voice = interaction.member.voice?.channel;
    if (!voice) {
      return interaction.reply({
        content: 'Önce bir ses kanalına katılmalısın.',
        flags: MessageFlags.Ephemeral
      });
    }

    await interaction.deferReply();
    const query = interaction.options.getString('arama');
    const found = await searchTrack(query).catch((error) => {
      console.error('[VEXORYN MUSIC]', error.message);
      return null;
    });
    if (!found) return interaction.editReply('Bu aramayla eşleşen bir parça bulunamadı.');

    const tracks = (Array.isArray(found) ? found : [found]).slice(0, 20).map(track => ({
      title: track.title || 'Bilinmeyen parça',
      url: track.url || (track.id ? `https://www.youtube.com/watch?v=${track.id}` : null),
      author: track.author?.name || track.channel?.name || '',
      thumbnail: track.thumbnails?.at(-1)?.url || track.thumbnail?.url || null,
      duration: Number(track.lengthSeconds ?? track.durationInSec)
        ? Number(track.lengthSeconds ?? track.durationInSec) * 1000
        : 0,
      requester: interaction.user
    }));
    if (!tracks.length || !tracks[0].url) {
      return interaction.editReply('Arama sonucu geçerli bir YouTube bağlantısı içermiyor. Farklı bir arama veya doğrudan YouTube video bağlantısı dene.');
    }

    const player = client.lavalink.getPlayer(interaction.guildId);
    if (player?.voiceChannelId && player.voiceChannelId !== voice.id) {
      return interaction.editReply('VEXORYN başka bir ses kanalında çalıyor.');
    }
    const activePlayer = player || client.lavalink.createPlayer({
      guildId: interaction.guildId,
      voiceChannelId: voice.id,
      textChannelId: interaction.channelId,
      selfDeaf: true,
      volume: 70
    });

    try {
      await addAndPlay(client, activePlayer, tracks[0]);
    } catch (error) {
      console.error('[VEXORYN MUSIC] Akış başlatılamadı:', error);
      client.lavalink.destroyPlayer(interaction.guildId);
      return interaction.editReply('Bu parçanın ses akışı başlatılamadı. Başka bir arama veya YouTube video bağlantısı dene.');
    }
    for (const track of tracks.slice(1)) activePlayer.queue.push(track);

    await interaction.editReply({
      embeds: [elixEmbed(
        'Kuyruğa eklendi',
        `**${tracks[0].title}**\nİsteyen: ${interaction.user}\nParça sayısı: **${tracks.length}**`,
        0x7DD3A7
      )]
    });
  }
};
