const state = {
  csrf: '',
  user: null,
  isOwner: false,
  guilds: [],
  guildId: '',
  channels: [],
  overview: null,
  status: null,
  page: 'overview',
  admins: []
};

const pageTitles = {
  overview: 'Genel bakış',
  security: 'Güvenlik ayarları',
  messages: 'Sunucuya mesaj gönder',
  giveaways: 'Çekiliş yönetimi',
  music: 'Müzik geçmişi',
  audit: 'Denetim kayıtları',
  admins: 'Panel yöneticileri'
};

const elements = {
  login: document.getElementById('loginView'),
  dashboard: document.getElementById('dashboardView'),
  notice: document.getElementById('loginNotice'),
  loginButton: document.getElementById('loginButton'),
  guildSelect: document.getElementById('guildSelect'),
  pageTitle: document.getElementById('pageTitle'),
  pageContent: document.getElementById('pageContent'),
  toast: document.getElementById('toast')
};

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function safeHttpUrl(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(/Z$|[+-]\d\d:\d\d$/.test(value) ? value : `${value.replace(' ', 'T')}Z`);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('tr-TR');
}

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const minutes = Math.floor(total / 60);
  return `${minutes}:${String(total % 60).padStart(2, '0')}`;
}

function showNotice(message, type = 'error') {
  elements.notice.textContent = message;
  elements.notice.className = `notice ${type}`;
  elements.notice.hidden = false;
}

let toastTimer;
function toast(message, error = false) {
  elements.toast.textContent = message;
  elements.toast.classList.toggle('error', error);
  elements.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { elements.toast.hidden = true; }, 5000);
}

async function request(path, options = {}) {
  const method = options.method || 'GET';
  const headers = { ...(options.headers || {}) };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) headers['X-CSRF-Token'] = state.csrf;
  const response = await fetch(path, {
    ...options,
    method,
    headers,
    credentials: 'same-origin',
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    cache: 'no-store'
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    state.csrf = '';
    showLogin('Oturum süren doldu. Devam etmek için yeniden Discord ile giriş yap.');
  }
  if (!response.ok) throw new Error(data.error || `İstek başarısız oldu (${response.status}).`);
  return data;
}

function showLogin(message = '') {
  elements.dashboard.hidden = true;
  elements.login.hidden = false;
  if (message) showNotice(message);
}

function showDashboard(auth) {
  state.csrf = auth.csrfToken;
  state.user = auth.user;
  state.isOwner = auth.isOwner;
  elements.login.hidden = true;
  elements.dashboard.hidden = false;
  document.getElementById('userName').textContent = auth.user.username || 'Owner';
  document.getElementById('adminsNav').hidden = !state.isOwner;
}

function channelOptions(selectedId = '') {
  return `<option value="">Kanal seç</option>${state.channels.map((channel) =>
    `<option value="${escapeHtml(channel.id)}" ${channel.id === selectedId ? 'selected' : ''}>#${escapeHtml(channel.name)}</option>`
  ).join('')}`;
}

function renderTrack(track) {
  if (!track) {
    return `<article class="panel-card"><div class="section-heading"><h2>Şu an çalıyor</h2><span class="tag">MÜZİK</span></div><div class="empty-state">Şu anda aktif parça yok.</div></article>`;
  }
  const cover = safeHttpUrl(track.thumbnail);
  const duration = Math.max(0, Number(track.duration) || 0) / 1000;
  const position = Math.max(0, Number(track.position) || 0) / 1000;
  const percent = duration ? Math.min(100, position / duration * 100) : 100;
  const trackLink = safeHttpUrl(track.url);
  return `<article class="panel-card"><div class="section-heading"><h2>Şu an çalıyor</h2><span class="tag green">${track.paused ? 'DURAKLATILDI' : 'CANLI'}</span></div>
    <div class="now-playing">${cover ? `<img class="cover" src="${escapeHtml(cover)}" alt="Parça kapağı">` : '<div class="cover"></div>'}
      <div><div class="track-title">${trackLink ? `<a href="${escapeHtml(trackLink)}" target="_blank" rel="noopener noreferrer">${escapeHtml(track.title)}</a>` : escapeHtml(track.title)}</div>
        <div class="track-meta">${escapeHtml(track.author)}${track.guild ? ` • ${escapeHtml(track.guild)}` : ''}</div>
        <div class="progress-track"><div class="progress-fill" style="width:${percent}%"></div></div>
        <div class="track-times"><span>${formatTime(position)}</span><span>${duration ? formatTime(duration) : 'Canlı'}</span></div>
      </div>
    </div></article>`;
}

function renderOverview() {
  const status = state.status || {};
  const guild = state.overview?.guild || {};
  elements.pageContent.innerHTML = `
    <section class="page-grid">
      <article class="stat-card"><span>BOT DURUMU</span><strong>${status.status === 'online' ? 'Çevrimiçi' : 'Başlıyor'}</strong></article>
      <article class="stat-card"><span>SUNUCUDAKİ ÜYE</span><strong>${Number(guild.memberCount || 0).toLocaleString('tr-TR')}</strong></article>
      <article class="stat-card"><span>GATEWAY PING</span><strong>${Number(status.ping || 0)} ms</strong></article>
      <article class="stat-card"><span>ÇALIŞMA SÜRESİ</span><strong>${Math.floor(Number(status.uptime || 0) / 3600)} sa</strong></article>
    </section>
    ${renderTrack(state.overview?.musicNowPlaying)}
    <section class="panel-card"><div class="section-heading"><h2>Sunucu özeti</h2><span class="tag">${escapeHtml(guild.name || 'Sunucu seç')}</span></div>
      <div class="page-grid">
        <article class="stat-card"><span>RAT KORUMASI</span><strong>${state.overview?.settings?.rat_protection ? 'Açık' : 'Kapalı'}</strong></article>
        <article class="stat-card"><span>ANTI-SPAM</span><strong>${state.overview?.settings?.anti_spam ? 'Açık' : 'Kapalı'}</strong></article>
        <article class="stat-card"><span>AKTİF ÇEKİLİŞ</span><strong>${state.overview?.giveaways?.length || 0}</strong></article>
        <article class="stat-card"><span>SON DENETİM</span><strong>${state.overview?.securityEvents?.length || 0}</strong></article>
      </div>
    </section>`;
}

function renderSecurity() {
  const settings = state.overview?.settings || {};
  const toggles = [
    ['rat_protection', 'RAT görsel koruması', 'Eşleşen referans görselleri ve RAT kanalını denetler.'],
    ['anti_spam', 'Anti-Spam', 'Kısa sürede tekrarlanan mesajları algılar.'],
    ['link_filter', 'Discord davet filtresi', 'Discord sunucu davet bağlantılarını engeller.'],
    ['raid_protection', 'Katılım dalgası uyarısı', 'Kısa sürede yoğun üye katılımlarını kaydeder.']
  ];
  elements.pageContent.innerHTML = `<form id="settingsForm" class="panel-card" data-form="settings">
    <div class="section-heading"><div><h2>Güvenlik modları</h2><p>Değişiklikler seçilen sunucuya hemen uygulanır.</p></div><span class="tag">OWNER PANEL</span></div>
    <div class="toggle-list">${toggles.map(([key, title, detail]) => `<label class="toggle-row"><span><b>${title}</b><small>${detail}</small></span><span class="toggle-control"><input type="checkbox" data-setting="${key}" ${settings[key] ? 'checked' : ''}><span></span></span></label>`).join('')}</div>
    <div class="form-grid" style="margin-top:16px">
      <label class="field">Denetim kayıt kanalı<select data-setting="log_channel_id">${channelOptions(settings.log_channel_id)}</select></label>
      <label class="field">Karşılama kanalı<select data-setting="welcome_channel_id">${channelOptions(settings.welcome_channel_id)}</select></label>
      <label class="field wide">RAT doğrulama kanalı<select data-setting="rat_channel_id">${channelOptions(settings.rat_channel_id)}</select></label>
    </div>
    <p class="warning panel-card">RAT korumasını açmadan önce Discord’da <code>/rat baseline</code> ile referans görseller ekle. Botun mesaj yönetme, üye atma ve log kanalına yazma izinlerini kontrol et.</p>
    <div class="button-row"><button class="button" type="submit">Ayarları kaydet</button></div>
  </form>`;
}

function renderMessages() {
  elements.pageContent.innerHTML = `<form class="panel-card" data-form="message">
    <div class="section-heading"><div><h2>Sunucu kanalına mesaj gönder</h2><p>Mesaj bot tarafından gönderilir; @everyone ve kullanıcı etiketleri otomatik engellenir.</p></div><span class="tag">GÜVENLİ GÖNDERİM</span></div>
    <div class="form-grid">
      <label class="field">Hedef kanal<select name="channelId" required>${channelOptions()}</select></label>
      <div class="field"><span>Gönderim</span><div class="empty-state">Sadece seçilen sunucudaki metin kanalları listelenir.</div></div>
      <label class="field wide">Mesaj içeriği<textarea name="content" maxlength="2000" required placeholder="Mesajını yaz (en fazla 2000 karakter)"></textarea></label>
    </div>
    <div class="button-row"><button class="button" type="submit">Mesajı gönder</button></div>
  </form>`;
}

function renderGiveaways() {
  const giveaways = state.overview?.giveaways || [];
  elements.pageContent.innerHTML = `<section class="panel-card">
    <div class="section-heading"><div><h2>Çekiliş başlat</h2><p>Bot çekilişi kalıcı olarak saklar ve süresi bitince kazananları otomatik seçer.</p></div><span class="tag">!giveaway / /giveaway</span></div>
    <form data-form="giveaway" class="form-grid">
      <label class="field wide">Ödül<input name="prize" maxlength="200" required placeholder="Örn. Nitro 1 ay"></label>
      <label class="field">Hedef kanal<select name="channelId" required>${channelOptions()}</select></label>
      <label class="field">Süre (dakika)<input name="durationMinutes" type="number" min="1" max="43200" value="60" required></label>
      <label class="field">Kazanan sayısı<input name="winnerCount" type="number" min="1" max="20" value="1" required></label>
      <div class="field"><span>Katılım</span><div class="empty-state">Üyeler gönderideki 🎉 düğmesine basarak katılır.</div></div>
      <div class="field wide"><button class="button" type="submit">Çekilişi başlat</button></div>
    </form>
  </section>
  <section class="panel-card"><div class="section-heading"><h2>Aktif çekilişler</h2><span class="tag">${giveaways.length} AKTİF</span></div>
    ${giveaways.length ? `<div class="data-list">${giveaways.map((giveaway) => `<article class="data-row"><div class="data-row-main"><b>${escapeHtml(giveaway.prize)}</b><small>#${escapeHtml(giveaway.channel_id)} • Bitiş: ${formatDate(giveaway.ends_at)} • ID: ${escapeHtml(giveaway.id)}</small></div><button class="button danger" data-action="end-giveaway" data-id="${escapeHtml(giveaway.id)}">Bitir</button></article>`).join('')}</div>` : '<div class="empty-state">Bu sunucuda aktif çekiliş yok.</div>'}
  </section>`;
}

function renderMusic() {
  const entries = state.overview?.musicHistory || [];
  elements.pageContent.innerHTML = `<section class="panel-card">
    <div class="section-heading"><div><h2>Müzik çalma geçmişi</h2><p>Parçayı isteyen kullanıcı ve parça bilgileri 90 gün saklanır. En son 100 kayıt gösterilir.</p></div><span class="tag">SON 90 GÜN</span></div>
    ${entries.length ? `<div class="data-list">${entries.map((entry) => {
      const link = safeHttpUrl(entry.url);
      return `<article class="data-row">${entry.thumbnail && safeHttpUrl(entry.thumbnail) ? `<img class="cover" src="${escapeHtml(safeHttpUrl(entry.thumbnail))}" alt="">` : ''}
        <div class="data-row-main"><b>${link ? `<a href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">${escapeHtml(entry.title)}</a>` : escapeHtml(entry.title)}</b>
        <small>${escapeHtml(entry.author || 'Bilinmeyen sanatçı')} • İsteyen: ${escapeHtml(entry.requester_name || 'Bilinmiyor')} ${entry.requester_id ? `(<code>${escapeHtml(entry.requester_id)}</code>)` : ''}<br>${formatDate(entry.created_at)}</small></div></article>`;
    }).join('')}</div>` : '<div class="empty-state">Henüz müzik geçmişi yok. Parça istendiğinde burada görünür.</div>'}
  </section>`;
}

function renderAudit() {
  const events = state.overview?.securityEvents || [];
  const warnings = state.overview?.warnings || [];
  elements.pageContent.innerHTML = `<section class="panel-card"><div class="section-heading"><div><h2>Güvenlik olayları</h2><p>Botun güvenlik ve moderasyon olayları kaydedilir.</p></div><span class="tag">${events.length} KAYIT</span></div>
    ${events.length ? `<div class="data-list">${events.map((event) => `<article class="data-row"><div class="data-row-main"><b>${escapeHtml(event.title)}</b><small>${escapeHtml(event.description)}<br>${formatDate(event.created_at)}</small></div></article>`).join('')}</div>` : '<div class="empty-state">Henüz kayıt bulunmuyor.</div>'}
  </section>
  <section class="panel-card"><div class="section-heading"><h2>Üye uyarıları</h2><span class="tag">${warnings.length} KAYIT</span></div>
    ${warnings.length ? `<div class="data-list">${warnings.map((warning) => `<article class="data-row"><div class="data-row-main"><b>Üye <code>${escapeHtml(warning.user_id)}</code></b><small>${escapeHtml(warning.reason)} • Moderatör: ${escapeHtml(warning.moderator_id)}<br>${formatDate(warning.created_at)}</small></div></article>`).join('')}</div>` : '<div class="empty-state">Henüz uyarı kaydı yok.</div>'}
  </section>`;
}

async function renderAdmins() {
  if (!state.isOwner) {
    elements.pageContent.innerHTML = '<div class="empty-state">Bu bölüm yalnızca ana bot sahibine açıktır.</div>';
    return;
  }
  const admins = await request('/api/admins');
  state.admins = admins;
  elements.pageContent.innerHTML = `<section class="panel-card"><div class="section-heading"><div><h2>Panel yöneticisi ekle</h2><p>Eklediğin hesap, bu Discord ID ile OAuth giriş yaptığında yetki kazanır. Ana OWNER_ID değiştirilemez.</p></div><span class="tag">ANA OWNER</span></div>
    <form data-form="admin" class="form-grid">
      <label class="field">Discord kullanıcı ID'si<input name="userId" inputmode="numeric" pattern="[0-9]{17,20}" maxlength="20" required placeholder="Discord Developer Mode ile kopyala"></label>
      <div class="field"><span>Yetkilendirme</span><div class="empty-state">Kullanıcı Discord ile tekrar giriş yaparak kimliğini doğrular.</div></div>
      <div class="field wide"><button class="button" type="submit">Yönetici ekle</button></div>
    </form></section>
    <section class="panel-card"><div class="section-heading"><h2>Yetkilendirilmiş hesaplar</h2><span class="tag">${admins.length} YÖNETİCİ</span></div>
      ${admins.length ? `<div class="data-list">${admins.map((admin) => `<article class="data-row"><div class="data-row-main"><b>Discord ID <code>${escapeHtml(admin.user_id)}</code></b><small>Ekleyen: ${escapeHtml(admin.added_by)} • ${formatDate(admin.created_at)}</small></div><button class="button danger" data-action="remove-admin" data-id="${escapeHtml(admin.user_id)}">Kaldır</button></article>`).join('')}</div>` : '<div class="empty-state">Ek panel yöneticisi yok.</div>'}
    </section>`;
}

function renderCurrentPage() {
  elements.pageTitle.textContent = pageTitles[state.page] || pageTitles.overview;
  document.querySelectorAll('.nav-item').forEach((item) => item.classList.toggle('active', item.dataset.page === state.page));
  if (!state.guildId && state.page !== 'admins') {
    elements.pageContent.innerHTML = '<div class="empty-state">Yönetmek için önce bir sunucu seç.</div>';
    return;
  }
  if (state.page === 'overview') renderOverview();
  else if (state.page === 'security') renderSecurity();
  else if (state.page === 'messages') renderMessages();
  else if (state.page === 'giveaways') renderGiveaways();
  else if (state.page === 'music') renderMusic();
  else if (state.page === 'audit') renderAudit();
  else if (state.page === 'admins') renderAdmins().catch((error) => toast(error.message, true));
}

async function loadGuildData() {
  if (!state.guildId) {
    state.overview = null;
    state.channels = [];
    renderCurrentPage();
    return;
  }
  const encodedGuildId = encodeURIComponent(state.guildId);
  const [overview, channels] = await Promise.all([
    request(`/api/guilds/${encodedGuildId}/overview`),
    request(`/api/guilds/${encodedGuildId}/channels`)
  ]);
  state.overview = overview;
  state.channels = channels;
  renderCurrentPage();
}

async function refreshStatus() {
  state.status = await request('/api/status');
  document.getElementById('sidebarStatus').textContent = state.status.status === 'online' ? 'Çevrimiçi' : 'Başlıyor';
  if (state.overview && state.guildId) {
    state.overview.musicNowPlaying = state.status.musicPlayers
      ?.find((track) => track.guildId === state.guildId) || null;
  }
  if (state.page === 'overview') renderOverview();
}

async function initializeDashboard(auth) {
  showDashboard(auth);
  try {
    const [guilds, status] = await Promise.all([request('/api/guilds'), request('/api/status')]);
    state.guilds = guilds;
    state.status = status;
    elements.guildSelect.innerHTML = guilds.length
      ? guilds.map((guild) => `<option value="${escapeHtml(guild.id)}">${escapeHtml(guild.name)} (${Number(guild.memberCount).toLocaleString('tr-TR')})</option>`).join('')
      : '<option value="">Bot henüz bir sunucuda yok</option>';
    state.guildId = guilds[0]?.id || '';
    if (!guilds.length) {
      renderCurrentPage();
      return;
    }
    await loadGuildData();
    await refreshStatus();
  } catch (error) {
    toast(error.message, true);
  }
}

document.querySelectorAll('.nav-item').forEach((button) => {
  button.addEventListener('click', () => {
    state.page = button.dataset.page;
    renderCurrentPage();
  });
});

elements.guildSelect.addEventListener('change', async () => {
  state.guildId = elements.guildSelect.value;
  try {
    await loadGuildData();
  } catch (error) {
    toast(error.message, true);
  }
});

elements.pageContent.addEventListener('submit', async (event) => {
  const form = event.target.closest('form[data-form]');
  if (!form) return;
  event.preventDefault();
  const data = new FormData(form);
  const guildPath = `/api/guilds/${encodeURIComponent(state.guildId)}`;
  try {
    if (form.dataset.form === 'settings') {
      const values = {};
      form.querySelectorAll('[data-setting]').forEach((input) => {
        values[input.dataset.setting] = input.type === 'checkbox'
          ? input.checked
          : input.value || null;
      });
      await request(`${guildPath}/settings`, { method: 'PATCH', body: values });
      toast('Güvenlik ayarları güncellendi.');
    } else if (form.dataset.form === 'message') {
      await request(`${guildPath}/messages`, {
        method: 'POST',
        body: { channelId: data.get('channelId'), content: data.get('content') }
      });
      form.reset();
      toast('Mesaj sunucuya gönderildi.');
    } else if (form.dataset.form === 'giveaway') {
      await request(`${guildPath}/giveaways`, {
        method: 'POST',
        body: {
          channelId: data.get('channelId'),
          prize: data.get('prize'),
          durationMinutes: Number(data.get('durationMinutes')),
          winnerCount: Number(data.get('winnerCount'))
        }
      });
      form.reset();
      toast('Çekiliş başlatıldı.');
    } else if (form.dataset.form === 'admin') {
      await request('/api/admins', { method: 'POST', body: { userId: data.get('userId').trim() } });
      form.reset();
      toast('Panel yöneticisi eklendi.');
    }
    await loadGuildData();
    if (state.page === 'admins') await renderAdmins();
  } catch (error) {
    toast(error.message, true);
  }
});

elements.pageContent.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  button.disabled = true;
  try {
    if (button.dataset.action === 'end-giveaway') {
      await request(`/api/guilds/${encodeURIComponent(state.guildId)}/giveaways/${encodeURIComponent(button.dataset.id)}/end`, { method: 'POST', body: {} });
      toast('Çekiliş sonlandırıldı.');
      await loadGuildData();
    } else if (button.dataset.action === 'remove-admin') {
      await request(`/api/admins/${encodeURIComponent(button.dataset.id)}`, { method: 'DELETE' });
      toast('Panel yöneticisi kaldırıldı.');
      await renderAdmins();
    }
  } catch (error) {
    toast(error.message, true);
  } finally {
    button.disabled = false;
  }
});

document.getElementById('logoutButton').addEventListener('click', async () => {
  try {
    await request('/api/auth/logout', { method: 'POST', body: {} });
  } finally {
    window.location.assign('/');
  }
});

function updateClock() {
  document.getElementById('clock').textContent = new Date().toLocaleTimeString('tr-TR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Istanbul'
  }) + ' UTC+3';
}

async function start() {
  updateClock();
  setInterval(updateClock, 30_000);
  try {
    const auth = await request('/api/auth');
    const loginState = new URLSearchParams(location.search).get('login');
    if (loginState === 'unauthorized') {
      showNotice('Bu Discord hesabına panel yetkisi verilmemiş. Ana owner’dan erişim iste.');
      history.replaceState(null, '', '/');
    } else if (loginState === 'cancelled') {
      showNotice('Discord girişini tamamlamadın. İstediğinde yeniden deneyebilirsin.', 'info');
      history.replaceState(null, '', '/');
    } else if (loginState === 'error') {
      showNotice('Discord ile giriş tamamlanamadı. OAuth ayarlarını kontrol edip tekrar dene.');
      history.replaceState(null, '', '/');
    }

    if (auth.authenticated) {
      await initializeDashboard(auth);
      setInterval(() => {
        if (!elements.dashboard.hidden) refreshStatus().catch((error) => toast(error.message, true));
      }, 10_000);
    } else if (!auth.oauthConfigured) {
      elements.loginButton.setAttribute('aria-disabled', 'true');
      showNotice('Discord OAuth henüz yapılandırılmamış. Railway Variables alanına OAuth secret ve oturum secret eklenmeli.');
    }
  } catch (error) {
    showLogin(error.message || 'Panel bağlantısı kurulamadı.');
  }
}

start();
