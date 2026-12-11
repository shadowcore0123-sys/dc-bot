import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import express from 'express';
import { ChannelType, PermissionFlagsBits } from 'discord.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGiveaway, finishGiveaway } from '../systems/entertainment/giveaways.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const sessionCookieName = 'vexoryn_session';
const stateCookieName = 'vexoryn_oauth_state';
const sessionLifetimeSeconds = 8 * 60 * 60;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function parseCookies(header = '') {
  return Object.fromEntries(header.split(';').map((part) => {
    const separator = part.indexOf('=');
    if (separator < 0) return ['', ''];
    const name = part.slice(0, separator).trim();
    try {
      return [name, decodeURIComponent(part.slice(separator + 1).trim())];
    } catch {
      return [name, ''];
    }
  }).filter(([name]) => name));
}

function equalText(left, right) {
  const leftBytes = Buffer.from(String(left));
  const rightBytes = Buffer.from(String(right));
  return leftBytes.length === rightBytes.length && timingSafeEqual(leftBytes, rightBytes);
}

function signPayload(payload, secret) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${signature}`;
}

function verifyPayload(token, secret) {
  if (!token || typeof token !== 'string') return null;
  const [encoded, signature, extra] = token.split('.');
  if (!encoded || !signature || extra) return null;
  const expected = createHmac('sha256', secret).update(encoded).digest('base64url');
  if (!equalText(signature, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    return payload.exp > Date.now() ? payload : null;
  } catch {
    return null;
  }
}

function setCookie(res, name, value, maxAge, secure) {
  const attributes = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`
  ];
  if (secure) attributes.push('Secure');
  res.append('Set-Cookie', attributes.join('; '));
}

function clearCookie(res, name, secure) {
  const attributes = [
    `${name}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT'
  ];
  if (secure) attributes.push('Secure');
  res.append('Set-Cookie', attributes.join('; '));
}

function isTextChannel(channel) {
  return channel
    && (channel.type === ChannelType.GuildText || channel.type === ChannelType.GuildAnnouncement);
}

function makeRateLimiter(maximum, windowMs) {
  const clients = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const current = clients.get(key);
    const state = !current || current.expiresAt <= now
      ? { count: 0, expiresAt: now + windowMs }
      : current;
    state.count += 1;
    clients.set(key, state);
    if (state.count > maximum) {
      res.set('Retry-After', String(Math.ceil((state.expiresAt - now) / 1000)));
      return res.status(429).json({ error: 'Çok fazla istek gönderdin. Biraz sonra tekrar dene.' });
    }
    if (clients.size > 1000) {
      for (const [clientIp, entry] of clients) {
        if (entry.expiresAt <= now) clients.delete(clientIp);
      }
    }
    return next();
  };
}

function isAllowedDashboardUser(client, userId) {
  return Boolean(userId && (
    userId === client.config.ownerId
    || client.db.isDashboardAdmin(userId)
  ));
}

function sessionFromRequest(req, client) {
  const secret = client.config.dashboard.sessionSecret;
  if (!secret) return null;
  const token = parseCookies(req.headers.cookie)[sessionCookieName];
  const signedSession = verifyPayload(token, secret);
  if (!signedSession?.sessionId) return null;
  const storedSession = client.db.getDashboardSession(signedSession.sessionId);
  if (!storedSession || !isAllowedDashboardUser(client, storedSession.user_id)) return null;
  return {
    sessionId: storedSession.session_id,
    userId: storedSession.user_id,
    username: storedSession.username,
    csrf: storedSession.csrf_token
  };
}

function dashboardReady(client) {
  return Boolean(
    client.config.ownerId
    && client.config.clientId
    && client.config.dashboard.oauthClientSecret
    && client.config.dashboard.sessionSecret?.length >= 32
    && client.config.dashboard.oauthRedirectUri
    && (!client.config.dashboard.behindProxy || client.config.dashboard.oauthRedirectUri.startsWith('https://'))
  );
}

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function getActiveTrack(client, guildId = null) {
  const player = guildId
    ? client.lavalink?.getPlayer(guildId)
    : [...(client.lavalink?.players?.values?.() || [])].find((candidate) => candidate.track);
  if (!player) return null;
  const track = player.track;
  return {
    guildId: player.guildId,
    title: track.title,
    author: track.author || '',
    thumbnail: track.thumbnail || null,
    url: track.url || null,
    duration: track.duration || 0,
    position: player.audioPlayer?.state?.resource?.playbackDuration || 0,
    paused: player.paused,
    guild: client.guilds.cache.get(player.guildId)?.name || ''
  };
}

async function getGuildChannel(guild, channelId) {
  let channel = guild.channels.cache.get(channelId);
  if (!channel) {
    try {
      channel = await guild.channels.fetch(channelId);
    } catch (error) {
      if (error.code === 10003 || error.code === 'UNKNOWN_CHANNEL') {
        throw new HttpError(400, 'Bu sunucuda böyle bir kanal bulunamadı.');
      }
      throw error;
    }
  }
  if (!isTextChannel(channel) || channel.guildId !== guild.id) {
    throw new HttpError(400, 'Bu sunucuda geçerli bir metin kanalı seçmelisin.');
  }
  return channel;
}

function requireOwner(client, req, res, next) {
  if (req.dashboardSession.userId !== client.config.ownerId) {
    return res.status(403).json({ error: 'Bu işlem yalnızca ana bot sahibine açıktır.' });
  }
  return next();
}

export function startDashboard(client) {
  const app = express();
  const secureCookies = client.config.dashboard.oauthRedirectUri.startsWith('https://');
  const oauthConfigured = dashboardReady(client);
  app.disable('x-powered-by');
  app.set('trust proxy', client.config.dashboard.behindProxy ? 1 : false);
  app.use((_req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; connect-src 'self'; form-action 'self'; base-uri 'self'; frame-ancestors 'none'"
    });
    if (secureCookies) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    next();
  });
  app.use(express.json({ limit: '16kb' }));
  app.use(express.static(path.join(here, '../../dashboard/public')));

  const loginRateLimit = makeRateLimiter(10, 60_000);
  const apiRateLimit = makeRateLimiter(120, 60_000);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', bot: client.isReady() ? 'online' : 'starting' });
  });

  app.get('/auth/login', loginRateLimit, (req, res) => {
    if (!oauthConfigured) {
      return res.status(503).send('Discord OAuth ayarları eksik. Railway Variables değerlerini kontrol et.');
    }
    const state = randomBytes(32).toString('base64url');
    const signedState = signPayload({ state, exp: Date.now() + 10 * 60_000 }, client.config.dashboard.sessionSecret);
    setCookie(res, stateCookieName, signedState, 600, secureCookies);
    const authorize = new URL('https://discord.com/oauth2/authorize');
    authorize.search = new URLSearchParams({
      client_id: client.config.clientId,
      redirect_uri: client.config.dashboard.oauthRedirectUri,
      response_type: 'code',
      scope: 'identify',
      state
    }).toString();
    return res.redirect(authorize.toString());
  });

  app.get('/auth/callback', loginRateLimit, asyncRoute(async (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    clearCookie(res, stateCookieName, secureCookies);

    if (!oauthConfigured) throw new HttpError(503, 'Discord OAuth ayarları eksik.');
    const signedState = verifyPayload(cookies[stateCookieName], client.config.dashboard.sessionSecret);
    if (req.query.error) return res.redirect('/?login=cancelled');
    if (!signedState?.state || !equalText(signedState.state, req.query.state || '')) {
      throw new HttpError(400, 'Discord giriş doğrulaması başarısız oldu. Lütfen yeniden giriş yap.');
    }
    if (typeof req.query.code !== 'string') {
      throw new HttpError(400, 'Discord giriş kodu eksik. Lütfen yeniden giriş yap.');
    }

    const tokenResponse = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: client.config.clientId,
        client_secret: client.config.dashboard.oauthClientSecret,
        grant_type: 'authorization_code',
        code: req.query.code,
        redirect_uri: client.config.dashboard.oauthRedirectUri
      })
    });
    if (!tokenResponse.ok) {
      console.error('[VEXORYN PANEL] Discord OAuth token exchange failed:', tokenResponse.status);
      throw new HttpError(502, 'Discord ile giriş tamamlanamadı. Ayarları kontrol edip tekrar dene.');
    }
    const tokenData = await tokenResponse.json();
    if (typeof tokenData.access_token !== 'string') {
      throw new HttpError(502, 'Discord giriş yanıtı geçersiz oldu.');
    }

    const userResponse = await fetch('https://discord.com/api/users/@me', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });
    if (!userResponse.ok) {
      console.error('[VEXORYN PANEL] Discord identity lookup failed:', userResponse.status);
      throw new HttpError(502, 'Discord hesabı doğrulanamadı. Lütfen tekrar giriş yap.');
    }
    const user = await userResponse.json();
    if (!isAllowedDashboardUser(client, user.id)) {
      return res.redirect('/?login=unauthorized');
    }

    const expiresAt = new Date(Date.now() + sessionLifetimeSeconds * 1000).toISOString();
    const sessionId = randomBytes(32).toString('base64url');
    const csrfToken = randomBytes(32).toString('base64url');
    client.db.createDashboardSession({
      sessionId,
      userId: user.id,
      username: user.global_name || user.username,
      csrfToken,
      expiresAt
    });
    const session = signPayload({
      sessionId,
      exp: Date.parse(expiresAt)
    }, client.config.dashboard.sessionSecret);
    setCookie(res, sessionCookieName, session, sessionLifetimeSeconds, secureCookies);
    return res.redirect('/');
  }));

  app.get('/api/auth', apiRateLimit, (req, res) => {
    res.set('Cache-Control', 'no-store');
    const session = sessionFromRequest(req, client);
    if (!session) {
      if (parseCookies(req.headers.cookie)[sessionCookieName]) {
        clearCookie(res, sessionCookieName, secureCookies);
      }
      return res.json({
        authenticated: false,
        oauthConfigured,
        ownerIdConfigured: Boolean(client.config.ownerId)
      });
    }
    return res.json({
      authenticated: true,
      oauthConfigured,
      csrfToken: session.csrf,
      user: { id: session.userId, username: session.username },
      isOwner: session.userId === client.config.ownerId
    });
  });

  app.use('/api', apiRateLimit, (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!oauthConfigured) {
      return res.status(503).json({ error: 'Panel girişi yapılandırılmamış.' });
    }
    const session = sessionFromRequest(req, client);
    if (!session) {
      clearCookie(res, sessionCookieName, secureCookies);
      return res.status(401).json({ error: 'Discord hesabınla yeniden giriş yapmalısın.' });
    }
    req.dashboardSession = session;
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)
      && !equalText(req.get('x-csrf-token') || '', session.csrf || '')) {
      return res.status(403).json({ error: 'İstek doğrulaması başarısız oldu. Sayfayı yenileyip tekrar dene.' });
    }
    return next();
  });

  app.post('/api/auth/logout', (req, res) => {
    client.db.deleteDashboardSession(req.dashboardSession.sessionId);
    clearCookie(res, sessionCookieName, secureCookies);
    res.json({ ok: true });
  });

  app.get('/api/status', (req, res) => {
    const track = getActiveTrack(client);
    const musicPlayers = [...(client.lavalink?.players?.keys?.() || [])]
      .map((guildId) => getActiveTrack(client, guildId))
      .filter(Boolean);
    res.set('Cache-Control', 'no-store');
    res.json({
      name: client.user?.username || 'VEXORYN',
      avatar: client.user?.displayAvatarURL({ size: 128 }) || null,
      status: client.isReady() ? 'online' : 'starting',
      uptime: Math.floor(process.uptime()),
      ping: client.ws.ping,
      guilds: client.guilds.cache.size,
      users: client.guilds.cache.reduce((sum, guild) => sum + (guild.memberCount || 0), 0),
      musicEnabled: Boolean(client.lavalink),
      musicConnected: Boolean(client.lavalink?.useable),
      musicNowPlaying: track,
      musicPlayers,
      database: path.basename(client.db.path)
    });
  });

  app.get('/api/guilds', (_req, res) => {
    const guilds = [...client.guilds.cache.values()]
      .map((guild) => ({
        id: guild.id,
        name: guild.name,
        icon: guild.iconURL({ size: 128 }),
        memberCount: guild.memberCount || 0
      }))
      .sort((left, right) => left.name.localeCompare(right.name));
    res.json(guilds);
  });

  app.get('/api/guilds/:guildId/channels', asyncRoute(async (req, res) => {
    const guild = client.guilds.cache.get(req.params.guildId);
    if (!guild) throw new HttpError(404, 'Sunucu bulunamadı.');
    const channels = [...guild.channels.cache.values()]
      .filter(isTextChannel)
      .map((channel) => ({ id: channel.id, name: channel.name, type: channel.type }))
      .sort((left, right) => left.name.localeCompare(right.name));
    res.json(channels);
  }));

  app.get('/api/guilds/:guildId/overview', (req, res) => {
    const guild = client.guilds.cache.get(req.params.guildId);
    if (!guild) return res.status(404).json({ error: 'Sunucu bulunamadı.' });
    const settings = client.db.getGuildSettings(guild.id);
    const player = client.lavalink?.getPlayer(guild.id);
    const activeGiveaways = client.db.getActiveGiveaways(guild.id);
    const warnings = client.db.all(
      'SELECT id, user_id, moderator_id, reason, created_at FROM warnings WHERE guild_id = ? ORDER BY created_at DESC LIMIT 50',
      [guild.id]
    );
    res.set('Cache-Control', 'no-store');
    res.json({
      guild: { id: guild.id, name: guild.name, memberCount: guild.memberCount || 0 },
      settings,
      musicNowPlaying: player?.track ? getActiveTrack(client, guild.id) : null,
      musicHistory: client.db.getMusicHistory(guild.id, 100),
      securityEvents: client.db.getSecurityEvents(guild.id, 100),
      warnings,
      giveaways: activeGiveaways
    });
  });

  app.patch('/api/guilds/:guildId/settings', asyncRoute(async (req, res) => {
    const guild = client.guilds.cache.get(req.params.guildId);
    if (!guild) throw new HttpError(404, 'Sunucu bulunamadı.');
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      throw new HttpError(400, 'Ayar verisi geçersiz.');
    }
    const booleanFields = new Set(['rat_protection', 'anti_spam', 'link_filter', 'raid_protection']);
    const channelFields = new Set(['log_channel_id', 'welcome_channel_id', 'rat_channel_id']);
    const fields = {};
    for (const [key, value] of Object.entries(req.body)) {
      if (booleanFields.has(key)) {
        if (typeof value !== 'boolean') throw new HttpError(400, `${key} değeri true veya false olmalı.`);
        fields[key] = value ? 1 : 0;
      } else if (channelFields.has(key)) {
        if (value !== null && typeof value !== 'string') {
          throw new HttpError(400, `${key} kanal kimliği geçersiz.`);
        }
        if (value) await getGuildChannel(guild, value);
        fields[key] = value;
      } else {
        throw new HttpError(400, 'Desteklenmeyen bir ayar alanı gönderildi.');
      }
    }
    if (!Object.keys(fields).length) throw new HttpError(400, 'En az bir ayar seçmelisin.');
    if (fields.rat_protection === 1 && !client.db.getRatReferences(guild.id).length) {
      throw new HttpError(400, 'RAT korumasını açmadan önce /rat baseline ile referans görsel ekle.');
    }
    client.db.updateGuildSettings(guild.id, fields);
    client.db.addSecurityEvent(
      guild.id,
      'Güvenlik ayarları güncellendi',
      `Panel kullanıcısı: ${req.dashboardSession.username} (${req.dashboardSession.userId})\nDeğişen alanlar: ${Object.keys(fields).join(', ')}`,
      0xA78BFA
    );
    res.json({ ok: true, settings: client.db.getGuildSettings(guild.id) });
  }));

  app.post('/api/guilds/:guildId/messages', asyncRoute(async (req, res) => {
    const guild = client.guilds.cache.get(req.params.guildId);
    if (!guild) throw new HttpError(404, 'Sunucu bulunamadı.');
    const { channelId, content } = req.body || {};
    if (typeof channelId !== 'string' || typeof content !== 'string' || !content.trim() || content.length > 2000) {
      throw new HttpError(400, 'Kanal seçip 1–2000 karakter arasında bir mesaj yazmalısın.');
    }
    const channel = await getGuildChannel(guild, channelId);
    const botMember = guild.members.me;
    if (!channel.permissionsFor(botMember)?.has(PermissionFlagsBits.SendMessages)) {
      throw new HttpError(403, 'Botun seçilen kanala mesaj gönderme izni yok.');
    }
    const sent = await channel.send({
      content: content.trim(),
      allowedMentions: { parse: [], repliedUser: false }
    });
    client.db.addSecurityEvent(
      guild.id,
      'Panelden mesaj gönderildi',
      `Kanal: #${channel.name}\nPanel kullanıcısı: ${req.dashboardSession.username} (${req.dashboardSession.userId})\nMesaj ID: ${sent.id}`,
      0xA78BFA
    );
    res.status(201).json({ ok: true, messageId: sent.id });
  }));

  app.post('/api/guilds/:guildId/giveaways', asyncRoute(async (req, res) => {
    const guild = client.guilds.cache.get(req.params.guildId);
    if (!guild) throw new HttpError(404, 'Sunucu bulunamadı.');
    const { channelId, prize, durationMinutes, winnerCount } = req.body || {};
    if (typeof prize !== 'string' || !prize.trim() || prize.length > 200) {
      throw new HttpError(400, 'Ödül 1–200 karakter arasında olmalı.');
    }
    if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 43_200) {
      throw new HttpError(400, 'Çekiliş süresi 1–43200 dakika arasında olmalı.');
    }
    if (!Number.isInteger(winnerCount) || winnerCount < 1 || winnerCount > 20) {
      throw new HttpError(400, 'Kazanan sayısı 1–20 arasında olmalı.');
    }
    const channel = await getGuildChannel(guild, channelId);
    if (!channel.permissionsFor(guild.members.me)?.has(PermissionFlagsBits.SendMessages | PermissionFlagsBits.EmbedLinks)) {
      throw new HttpError(403, 'Botun seçilen kanalda mesaj ve embed gönderme izni yok.');
    }
    const giveaway = await createGiveaway(client, {
      guild,
      channel,
      prize: prize.trim(),
      durationMinutes,
      winnerCount,
      createdBy: req.dashboardSession.userId
    });
    res.status(201).json({ ok: true, giveaway });
  }));

  app.post('/api/guilds/:guildId/giveaways/:giveawayId/end', asyncRoute(async (req, res) => {
    const result = await finishGiveaway(client, req.params.giveawayId, req.params.guildId);
    if (!result.ended) throw new HttpError(404, result.reason);
    res.json({ ok: true, result });
  }));

  app.get('/api/admins', (req, res, next) => requireOwner(client, req, res, next), (_req, res) => {
    res.json(client.db.getDashboardAdmins());
  });

  app.post('/api/admins', (req, res, next) => requireOwner(client, req, res, next), (req, res) => {
    const userId = req.body?.userId;
    if (typeof userId !== 'string' || !/^\d{17,20}$/.test(userId)) {
      return res.status(400).json({ error: 'Geçerli bir Discord kullanıcı ID’si gir.' });
    }
    if (userId === client.config.ownerId) {
      return res.status(400).json({ error: 'Ana bot sahibi zaten tüm panel yetkilerine sahip.' });
    }
    if (client.db.isDashboardAdmin(userId)) {
      return res.status(409).json({ error: 'Bu kullanıcı zaten panel yöneticisi.' });
    }
    client.db.addDashboardAdmin(userId, req.dashboardSession.userId);
    return res.status(201).json({ ok: true, admins: client.db.getDashboardAdmins() });
  });

  app.delete('/api/admins/:userId', (req, res, next) => requireOwner(client, req, res, next), (req, res) => {
    if (!/^\d{17,20}$/.test(req.params.userId)) {
      return res.status(400).json({ error: 'Discord kullanıcı ID’si geçersiz.' });
    }
    if (req.params.userId === client.config.ownerId) {
      return res.status(400).json({ error: 'Ana bot sahibi panelden kaldırılamaz.' });
    }
    client.db.removeDashboardAdmin(req.params.userId);
    client.db.revokeDashboardSessions(req.params.userId);
    return res.json({ ok: true, admins: client.db.getDashboardAdmins() });
  });

  app.use((error, _req, res, _next) => {
    const status = error instanceof HttpError ? error.status : 500;
    if (status >= 500) console.error('[VEXORYN PANEL] İstek başarısız:', error);
    return res.status(status).json({
      error: status >= 500 ? 'İşlem tamamlanamadı. Bot konsolundaki hata kaydını kontrol et.' : error.message
    });
  });

  const server = app.listen(client.config.dashboard.port, client.config.dashboard.host, () => {
    console.log(`[VEXORYN PANEL] Listening on ${client.config.dashboard.host}:${client.config.dashboard.port}`);
    if (!oauthConfigured) {
      console.error('[VEXORYN PANEL] Discord OAuth için OWNER_ID, DISCORD_CLIENT_SECRET ve en az 32 karakterli DASHBOARD_SESSION_SECRET gerekli.');
    }
  });
  return server;
}
