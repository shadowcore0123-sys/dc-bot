import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { ChannelType, PermissionFlagsBits } from 'discord.js';
import { createDatabase } from '../src/database/database.js';
import { startDashboard } from '../src/dashboard/server.js';

const ownerId = '987654321098765432';
const invitedAdminId = '12345678901234567';
let tempDirectory;
let db;
let server;
let baseUrl;
let discordUserId = ownerId;
let originalFetch;
let sentMessages;
let ownerCookie;
let ownerCsrf;
let requestedGuildIconSize;

const guildId = '111111111111111111';
const channelId = '222222222222222222';

before(async () => {
  tempDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'vexoryn-dashboard-test-'));
  process.env.RAILWAY_VOLUME_MOUNT_PATH = tempDirectory;
  db = await createDatabase();
  sentMessages = [];

  const channel = {
    id: channelId,
    guildId,
    name: 'general',
    type: ChannelType.GuildText,
    permissionsFor: () => ({ has: () => true }),
    async send(payload) {
      sentMessages.push(payload);
      return { id: '333333333333333333' };
    }
  };
  const channels = new Map([[channelId, channel]]);
  channels.fetch = async (id) => channels.get(id) || null;
  const guild = {
    id: guildId,
    name: 'Test server',
    memberCount: 12,
    iconURL: ({ size }) => {
      requestedGuildIconSize = size;
      return null;
    },
    channels: { cache: channels, fetch: channels.fetch },
    members: { me: { permissions: { has: (permission) => permission === PermissionFlagsBits.SendMessages } } }
  };
  const guilds = new Map([[guildId, guild]]);
  guilds.reduce = (callback, initial) => [...guilds.values()].reduce(callback, initial);

  const client = {
    config: {
      ownerId,
      clientId: '444444444444444444',
      dashboard: {
        host: '127.0.0.1',
        port: 0,
        oauthClientSecret: 'test-oauth-secret',
        sessionSecret: 'a-test-session-secret-with-more-than-thirty-two-characters',
        oauthRedirectUri: 'http://127.0.0.1:0/auth/callback'
      }
    },
    db,
    guilds: { cache: guilds },
    user: { username: 'VEXORYN', displayAvatarURL: () => null },
    ws: { ping: 24 },
    isReady: () => true
  };

  server = startDashboard(client);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  client.config.dashboard.oauthRedirectUri = `${baseUrl}/auth/callback`;

  originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, options) => {
    const url = new URL(input);
    if (url.hostname !== 'discord.com') return originalFetch(input, options);
    if (url.pathname === '/api/oauth2/token') {
      return Response.json({ access_token: 'mock-access-token' });
    }
    if (url.pathname === '/api/users/@me') {
      return Response.json({ id: discordUserId, username: 'TestUser', global_name: 'Test User' });
    }
    throw new Error(`Unexpected Discord API request: ${url.pathname}`);
  };
});

after(async () => {
  globalThis.fetch = originalFetch;
  if (server) await new Promise((resolve) => server.close(resolve));
  db?.close();
  if (tempDirectory) await fs.rm(tempDirectory, { recursive: true, force: true });
});

async function loginAs(userId) {
  discordUserId = userId;
  const login = await originalFetch(`${baseUrl}/auth/login`, { redirect: 'manual' });
  assert.equal(login.status, 302);
  const stateCookie = login.headers.get('set-cookie').match(/vexoryn_oauth_state=([^;,]+)/)?.[1];
  assert.ok(stateCookie);
  const authorize = new URL(login.headers.get('location'));
  const callback = await originalFetch(
    `${baseUrl}/auth/callback?code=mock-code&state=${encodeURIComponent(authorize.searchParams.get('state'))}`,
    {
      redirect: 'manual',
      headers: { Cookie: `vexoryn_oauth_state=${stateCookie}` }
    }
  );
  assert.equal(callback.status, 302);
  return callback.headers.get('set-cookie').match(/vexoryn_session=([^;,]+)/)?.[1] || null;
}

test('OAuth owner session protects APIs and supports audited server controls', async () => {
  const denied = await originalFetch(`${baseUrl}/api/status`);
  assert.equal(denied.status, 401);

  ownerCookie = await loginAs(ownerId);
  assert.ok(ownerCookie);
  const cookieHeader = `vexoryn_session=${ownerCookie}`;
  const authResponse = await originalFetch(`${baseUrl}/api/auth`, { headers: { Cookie: cookieHeader } });
  const auth = await authResponse.json();
  assert.equal(auth.isOwner, true);
  ownerCsrf = auth.csrfToken;

  const guildResponse = await originalFetch(`${baseUrl}/api/guilds`, {
    headers: { Cookie: cookieHeader }
  });
  assert.equal(guildResponse.status, 200);
  assert.equal(requestedGuildIconSize, 128);

  const csrfDenied = await originalFetch(`${baseUrl}/api/admins`, {
    method: 'POST',
    headers: { Cookie: cookieHeader, 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: invitedAdminId })
  });
  assert.equal(csrfDenied.status, 403);

  const addAdmin = await originalFetch(`${baseUrl}/api/admins`, {
    method: 'POST',
    headers: {
      Cookie: cookieHeader,
      'Content-Type': 'application/json',
      'X-CSRF-Token': auth.csrfToken
    },
    body: JSON.stringify({ userId: invitedAdminId })
  });
  assert.equal(addAdmin.status, 201);

  const sendMessage = await originalFetch(`${baseUrl}/api/guilds/${guildId}/messages`, {
    method: 'POST',
    headers: {
      Cookie: cookieHeader,
      'Content-Type': 'application/json',
      'X-CSRF-Token': auth.csrfToken
    },
    body: JSON.stringify({ channelId, content: 'Panel mesajı @everyone' })
  });
  assert.equal(sendMessage.status, 201);
  assert.deepEqual(sentMessages[0].allowedMentions.parse, []);

  const settings = await originalFetch(`${baseUrl}/api/guilds/${guildId}/settings`, {
    method: 'PATCH',
    headers: {
      Cookie: cookieHeader,
      'Content-Type': 'application/json',
      'X-CSRF-Token': auth.csrfToken
    },
    body: JSON.stringify({ anti_spam: true })
  });
  assert.equal(settings.status, 200);
  assert.ok(db.getSecurityEvents(guildId).some((event) => event.title === 'Güvenlik ayarları güncellendi'));
});

test('invited OAuth administrators cannot manage other administrators', async () => {
  const adminCookie = await loginAs(invitedAdminId);
  assert.ok(adminCookie);
  const cookieHeader = `vexoryn_session=${adminCookie}`;
  const authResponse = await originalFetch(`${baseUrl}/api/auth`, { headers: { Cookie: cookieHeader } });
  const auth = await authResponse.json();
  assert.equal(auth.authenticated, true);
  assert.equal(auth.isOwner, false);

  const result = await originalFetch(`${baseUrl}/api/admins`, {
    method: 'POST',
    headers: {
      Cookie: cookieHeader,
      'Content-Type': 'application/json',
      'X-CSRF-Token': auth.csrfToken
    },
    body: JSON.stringify({ userId: '12345678901234568' })
  });
  assert.equal(result.status, 403);

  const removeAdmin = await originalFetch(`${baseUrl}/api/admins/${invitedAdminId}`, {
    method: 'DELETE',
    headers: {
      Cookie: `vexoryn_session=${ownerCookie}`,
      'X-CSRF-Token': ownerCsrf
    }
  });
  assert.equal(removeAdmin.status, 200);
  const revoked = await originalFetch(`${baseUrl}/api/status`, { headers: { Cookie: cookieHeader } });
  assert.equal(revoked.status, 401);
});

test('OAuth rejects invalid state and unapproved Discord identities', async () => {
  const login = await originalFetch(`${baseUrl}/auth/login`, { redirect: 'manual' });
  const stateCookie = login.headers.get('set-cookie').match(/vexoryn_oauth_state=([^;,]+)/)?.[1];
  assert.ok(stateCookie);
  const badState = await originalFetch(`${baseUrl}/auth/callback?code=mock-code&state=invalid`, {
    redirect: 'manual',
    headers: { Cookie: `vexoryn_oauth_state=${stateCookie}` }
  });
  assert.equal(badState.status, 400);

  const unapprovedCookie = await loginAs('555555555555555555');
  assert.equal(unapprovedCookie, null);
});
