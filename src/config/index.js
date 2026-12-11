import 'dotenv/config';

const bool = (value, fallback = false) => {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
};

export const config = {
  token: process.env.DISCORD_TOKEN?.trim(),
  clientId: process.env.CLIENT_ID?.trim(),
  ownerId: process.env.OWNER_ID?.trim() || null,
  devGuildId: process.env.DEV_GUILD_ID?.trim() || null,
  color: Number.parseInt((process.env.BOT_COLOR || '0xA78BFA').replace(/^0x/i, ''), 16),
  dashboard: {
    enabled: bool(process.env.DASHBOARD_ENABLED, true),
    host: process.env.RAILWAY_ENVIRONMENT
      ? '0.0.0.0'
      : (process.env.DASHBOARD_HOST || '127.0.0.1'),
    port: Number(process.env.PORT || process.env.DASHBOARD_PORT || 3030)
  },
  groq: {
    apiKey: process.env.GROQ_API_KEY?.trim() || null,
    model: process.env.GROQ_MODEL?.trim() || 'qwen/qwen3.8-27b'
  },
  xpCooldownSeconds: Math.max(10, Number(process.env.XP_COOLDOWN_SECONDS || 60))
};

export function validateConfig() {
  const missing = [];
  if (!config.token || config.token === 'PASTE_BOT_TOKEN_HERE') missing.push('DISCORD_TOKEN');
  if (!config.clientId || config.clientId === 'PASTE_APPLICATION_ID_HERE') missing.push('CLIENT_ID');
  if (missing.length) {
    throw new Error(`Eksik .env ayarı: ${missing.join(', ')}. .env.example dosyasını .env olarak kopyalayıp doldur.`);
  }
}
