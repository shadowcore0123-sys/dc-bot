import {
  AudioPlayerStatus,
  createAudioPlayer,
  createAudioResource,
  joinVoiceChannel,
  NoSubscriberBehavior,
  VoiceConnectionStatus,
  entersState
} from '@discordjs/voice';
import { Quality, SearchType, Ytdl } from '@distube/ytdl-core';

const players = new Map();
const youtube = new Ytdl({ lang: 'en', country: 'US' });

export function setupMusic(client) {
  const nativeManager = {
    useable: true,
    players,
    getPlayer(guildId) {
      return players.get(guildId) || null;
    },
    createPlayer(options) {
      const guild = client.guilds.cache.get(options.guildId);
      if (!guild) throw new Error('Sunucu bulunamadı.');

      const connection = joinVoiceChannel({
        channelId: options.voiceChannelId,
        guildId: options.guildId,
        adapterCreator: guild.voiceAdapterCreator,
        selfDeaf: true
      });
      const audioPlayer = createAudioPlayer({
        behaviors: { noSubscriber: NoSubscriberBehavior.Pause }
      });
      connection.subscribe(audioPlayer);

      const player = {
        guildId: options.guildId,
        voiceChannelId: options.voiceChannelId,
        textChannelId: options.textChannelId,
        queue: [],
        loop: 'off',
        volume: options.volume || 70,
        connection,
        audioPlayer,
        playing: false,
        paused: false,
        track: null
      };
      players.set(options.guildId, player);

      audioPlayer.on(AudioPlayerStatus.Idle, () => {
        player.playing = false;
        if (player.loop === 'track' && player.track) {
          playTrack(client, player, player.track);
        } else if (player.loop === 'queue' && player.track) {
          player.queue.push(player.track);
          playNext(client, player);
        } else {
          playNext(client, player);
        }
      });
      connection.on(VoiceConnectionStatus.Disconnected, async () => {
        try {
          await Promise.race([
            entersState(connection, VoiceConnectionStatus.Signalling, 5000),
            entersState(connection, VoiceConnectionStatus.Connecting, 5000)
          ]);
        } catch {
          connection.destroy();
          players.delete(options.guildId);
        }
      });
      return player;
    },
    destroyPlayer(guildId) {
      const player = players.get(guildId);
      if (!player) return;
      player.queue.length = 0;
      player.audioPlayer.stop(true);
      player.connection.destroy();
      players.delete(guildId);
    }
  };
  console.log('[VEXORYN] Native müzik modülü aktif.');
  return nativeManager;
}

export async function initializeMusic(client) {
  if (!client.lavalink) return;
  console.log('[VEXORYN MUSIC] Native ses motoru hazır.');
}

export async function searchTrack(query) {
  const trimmedQuery = query.trim();
  if (/^https?:\/\//i.test(trimmedQuery)) {
    const url = new URL(trimmedQuery);
    const hostname = url.hostname.replace(/^www\./, '');
    if (hostname !== 'youtube.com' && hostname !== 'm.youtube.com' && hostname !== 'youtu.be') {
      throw new Error('Yalnızca YouTube bağlantıları destekleniyor.');
    }
    if (url.searchParams.has('list')) {
      const playlist = await youtube.getPlaylist(trimmedQuery, { limit: 20 });
      return playlist.videos;
    }
    const info = await youtube.getInfo(trimmedQuery);
    return info.videoDetails;
  }
  const results = await youtube.search(trimmedQuery, { limit: 1, type: SearchType.Video });
  return results[0] || null;
}

export async function playTrack(client, player, track) {
  if (!track.url) throw new Error('YouTube parçasının geçerli bağlantısı yok.');
  const stream = youtube.download(track.url, {
    quality: Quality.HighestAudio,
    filter: { hasAudio: true, hasVideo: false }
  });
  const resource = createAudioResource(stream, {
    inlineVolume: true
  });
  resource.volume?.setVolume(player.volume / 100);
  player.track = track;
  player.playing = true;
  player.paused = false;
  player.audioPlayer.play(resource);
  try {
    client.db.logMusicPlay(player.guildId, track);
  } catch (error) {
    console.error('[VEXORYN MUSIC] Çalma geçmişi kaydedilemedi:', error.message);
  }
  const channel = client.channels.cache.get(player.textChannelId);
  if (channel?.isTextBased()) {
    channel.send(`Şimdi çalıyor: **${track.title}**`).catch(() => {});
  }
}

async function playNext(client, player) {
  if (!player.queue.length) {
    player.track = null;
    player.playing = false;
    return;
  }
  const track = player.queue.shift();
  await playTrack(client, player, track).catch((error) => {
    console.error('[VEXORYN MUSIC]', error.message);
    playNext(client, player);
  });
}

export async function addAndPlay(client, player, track) {
  player.queue.push(track);
  if (!player.playing) await playTrack(client, player, player.queue.shift());
}
