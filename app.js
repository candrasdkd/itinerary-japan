(() => {
  const trip = window.TRIP_DATA;
  const main = document.querySelector('#main-content');
  const statusEl = document.querySelector('#trip-status');
  const modal = document.querySelector('#kanji-modal');
  const modalText = document.querySelector('#modal-kanji-text');
  const modalReading = document.querySelector('#modal-kanji-reading');
  const modalLabel = document.querySelector('#modal-kanji-label');
  const modalNote = document.querySelector('#modal-kanji-note');
  const modalCopyBtn = document.querySelector('#modal-copy-btn');
  const modalMapsLink = document.querySelector('#modal-maps-link');
  const metaTheme = document.querySelector('#meta-theme-color');

  const storageKey = 'japan-trip-2026';
  const themeKey = 'japan-trip-2026-theme';
  const numberFormat = new Intl.NumberFormat('id-ID');
  const rupiahFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
  const rateDateLabel = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${trip.budget.rateDate}T12:00:00+07:00`));

  const todayInJakarta = () => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const part = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return `${part.year}-${part.month}-${part.day}`;
  };

  // Device-local date/time (HP otomatis ikut zona waktu Jepang/Taiwan saat di sana)
  const localToday = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const localNowMinutes = () => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  };

  const initialDay = trip.days.find(({ id }) => id >= localToday()) || trip.days[0];
  const sosKey = 'japan-trip-2026-sos';
  const sosFields = [
    { key: 'nameJa', label: 'Nama penginapan (huruf Jepang)', placeholder: 'contoh: ホテル〇〇 新今宮', lang: 'ja' },
    { key: 'name', label: 'Nama penginapan (latin)', placeholder: 'contoh: Hotel XX Shin-Imamiya' },
    { key: 'address', label: 'Alamat (huruf Jepang, salin dari e-mail booking)', placeholder: '大阪府大阪市浪速区…', lang: 'ja', multiline: true },
    { key: 'phone', label: 'Telepon penginapan', placeholder: '+81-6-…', type: 'tel' },
    { key: 'hotelBooking', label: 'Nomor booking penginapan', placeholder: '' },
    { key: 'flightBooking', label: 'Kode booking EVA Air (PNR)', placeholder: '6 huruf/angka' },
    { key: 'insurance', label: 'Asuransi: nama & nomor polis', placeholder: '' },
    { key: 'insurancePhone', label: 'Hotline klaim asuransi', placeholder: '+62-…', type: 'tel' },
    { key: 'family', label: 'Kontak keluarga di Indonesia', placeholder: 'Nama · +62-…' },
  ];

  const state = {
    view: 'itinerary',
    activeDay: initialDay.id,
    routeFilter: 'all',
    routeQuery: '',
    kanjiFilter: 'all',
    kanjiQuery: '',
    completed: new Set(),
    people: trip.budget.people,
    jpyRate: trip.budget.rates.JPY,
    twdRate: trip.budget.rates.TWD,
    modalCopyValue: '',
    sos: {},
    sosEditing: false,
    prepTab: 'guide',
    didAutoScroll: false,
  };

  try {
    const savedSos = JSON.parse(localStorage.getItem(sosKey) || '{}');
    if (savedSos && typeof savedSos === 'object') {
      sosFields.forEach(({ key }) => {
        if (typeof savedSos[key] === 'string') state.sos[key] = savedSos[key];
      });
    }
  } catch {
    /* Ignore storage errors */
  }

  // Restore saved state (compatible with existing storage format)
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
    if (Array.isArray(saved.completed)) {
      state.completed = new Set(
        saved.completed.filter((i) => Number.isInteger(i) && i >= 0 && i < trip.checklist.length)
      );
    }
    if (saved.version === 3 && Number.isInteger(saved.people) && saved.people >= 1) state.people = saved.people;
    if (saved.version === 3 && Number.isFinite(saved.jpyRate) && saved.jpyRate >= 0) state.jpyRate = saved.jpyRate;
    if (saved.version === 3 && Number.isFinite(saved.twdRate) && saved.twdRate >= 0) state.twdRate = saved.twdRate;
  } catch {
    /* Ignore storage errors */
  }

  // Theme setup
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    if (metaTheme) metaTheme.setAttribute('content', theme === 'dark' ? '#0c0c0d' : '#f6f6f4');
  }

  try {
    const savedTheme = localStorage.getItem(themeKey);
    if (savedTheme === 'dark' || savedTheme === 'light') {
      applyTheme(savedTheme);
    } else if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
      applyTheme('dark');
    }
  } catch {
    /* Default light */
  }

  function toggleTheme() {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try {
      localStorage.setItem(themeKey, next);
    } catch {
      /* Ignore */
    }
  }

  function saveLocal() {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          version: 3,
          completed: [...state.completed],
          people: state.people,
          jpyRate: state.jpyRate,
          twdRate: state.twdRate,
        })
      );
    } catch {
      showToast('Penyimpanan lokal tidak tersedia.');
    }
  }

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
    ));
  }

  function splitPair(text) {
    const raw = String(text ?? '');
    const [first, ...rest] = raw.split(' · ');
    const second = rest.join(' · ').replace(/^\(|\)$/g, '').trim();
    return { main: first.trim(), sub: second };
  }

  function stripRomaji(raw) {
    const cleaned = String(raw ?? '').replace(/\s*·?\s*\([^)]*\)/g, '').trim();
    return cleaned || String(raw ?? '').trim();
  }

  function fmtCurrency(value, currency) {
    const mark = currency === 'JPY' ? '¥' : 'NT$';
    return `${mark}${numberFormat.format(value)}`;
  }

  function fmtIDR(value) {
    return `Rp${rupiahFormat.format(value)}`;
  }

  function amountFor(currency) {
    return trip.budget.items
      .filter((item) => item.currency === currency)
      .reduce((sum, item) => sum + item.amount, 0);
  }

  function rateFor(currency) {
    return currency === 'JPY' ? state.jpyRate : state.twdRate;
  }

  function totalIDR(people = state.people) {
    return trip.budget.items.reduce(
      (sum, item) => sum + item.amount * rateFor(item.currency) * people,
      0
    );
  }

  function tripStatusText() {
    const todayStr = todayInJakarta();
    const departure = new Date('2026-12-04T00:00:00+07:00');
    const today = new Date(`${todayStr}T00:00:00+07:00`);
    const days = Math.round((departure - today) / 86400000);
    if (days > 1) return `H-${days} berangkat`;
    if (days === 1) return 'Berangkat besok';
    if (days === 0) return 'Berangkat hari ini';
    if (todayStr <= '2026-12-12') return 'Sedang jalan';
    return 'Selesai';
  }

  function shortWeekday(weekday) {
    return String(weekday).slice(0, 3);
  }

  function routesForDay(day) {
    return trip.routes.filter((route) => route.date.includes(day.routeDay));
  }

  function updateBadges() {
    const text = `${state.completed.size}/${trip.checklist.length}`;
    document.querySelectorAll('[data-check-count]').forEach((el) => {
      el.textContent = text;
    });
    document.querySelectorAll('.segment-count').forEach((el) => {
      el.textContent = text;
    });
    document.querySelectorAll('[data-check-dot]').forEach((el) => {
      el.hidden = state.completed.size >= trip.checklist.length;
    });
    if (statusEl) statusEl.textContent = tripStatusText();
  }

  // Render Cards
  function startMinutes(time) {
    const match = /(\d{1,2}):(\d{2})/.exec(String(time || ''));
    return match ? Number(match[1]) * 60 + Number(match[2]) : -1;
  }

  function splitTime(time) {
    const [start, end] = String(time || '').split(/\s*-\s*/);
    return { start: start || '', end: end || '' };
  }

  // Kartu ringkas: yang tampil cuma judul, detail muncul saat diketuk
  function renderEventCard(event) {
    const pureKanji = event.kanji ? stripRomaji(event.kanji) : '';
    return `<details class="event-card fold">
      <summary>
        <span class="fold-main">
          <strong class="fold-title">${esc(event.title)}</strong>
          <span class="fold-sub">${esc(event.area)}</span>
        </span>
      </summary>
      <div class="fold-body">
        <p class="event-details">${esc(event.details)}</p>
        ${event.hours ? `<p class="event-hours">${esc(event.hours)}</p>` : ''}
        ${event.kanji ? `<button type="button" class="kanji-trigger" data-zoom-kanji="${esc(pureKanji)}" data-zoom-reading="${esc(event.kanji)}" data-zoom-label="${esc(event.title)}">
          <span lang="ja">${esc(event.kanji)}</span>
          <span class="kanji-trigger-icon" aria-hidden="true">⤢</span>
        </button>` : ''}
      </div>
    </details>`;
  }

  function renderRouteCard(route, showDateTag = false) {
    const from = splitPair(route.from);
    const to = splitPair(route.to);
    const dir = splitPair(route.direction);
    const service = splitPair(route.service);
    const timeSlot = splitPair(route.date);
    const isImportant = /penting|jangan/i.test(route.tip);
    const tip = route.tip.replace(/^PENTING:\s*/i, '');
    const kicker = showDateTag ? `${timeSlot.sub || timeSlot.main}${route.time ? ` · ${route.time}` : ''}` : '';

    return `<details class="route-card fold">
      <summary>
        <span class="fold-main">
          <strong class="fold-title">${esc(route.segment)}</strong>
          <span class="fold-sub">${kicker ? `${esc(kicker)} · ` : ''}${fmtCurrency(route.fare, route.currency)} · ${esc(route.duration)}${isImportant ? ' <span class="fold-flag">Ada catatan penting</span>' : ''}</span>
        </span>
      </summary>
      <div class="fold-body">
      <div class="route-head">
        ${route.time ? `<strong class="route-time">${esc(route.time)}</strong>` : ''}
        <span class="route-train">
          <strong>${esc(service.main)}</strong>
          ${service.sub ? `<span>${esc(service.sub)}</span>` : ''}
        </span>
      </div>

      <div class="station-line">
        <div class="station-col">
          <span class="station-role">Naik</span>
          <strong class="station-kanji" lang="ja">${esc(from.main)}</strong>
          ${from.sub ? `<span class="station-romaji">${esc(from.sub)}</span>` : ''}
        </div>
        <div class="station-arrow" aria-hidden="true">→</div>
        <div class="station-col">
          <span class="station-role">Turun</span>
          <strong class="station-kanji" lang="ja">${esc(to.main)}</strong>
          ${to.sub ? `<span class="station-romaji">${esc(to.sub)}</span>` : ''}
        </div>
      </div>

      <button type="button" class="direction-chip" data-zoom-kanji="${esc(dir.main)}" data-zoom-reading="${esc(dir.sub || route.line)}" data-zoom-label="${esc(route.segment)}" data-zoom-note="Dari ${esc(from.main)} menuju ${esc(to.main)}">
        <span class="direction-kicker">Cari tulisan ini di peron</span>
        <span class="direction-value" lang="ja">${esc(dir.main)}</span>
        <span class="kanji-trigger-icon" aria-hidden="true">⤢</span>
      </button>

      <p class="route-tip${isImportant ? ' is-important' : ''}">${isImportant ? '<strong>Penting:</strong> ' : ''}${esc(tip)}</p>

      <a class="maps-link" href="${esc(transitMapsUrl(route, from.main, to.main))}" target="_blank" rel="noopener noreferrer">Jadwal & peron di Google Maps ↗</a>
      </div>
    </details>`;
  }

  // Petunjuk transit Google Maps (jam kereta berikutnya, nomor peron)
  function transitMapsUrl(route, fromName, toName) {
    const place = (name) => {
      const base = String(name).split(/\s+/)[0];
      return route.currency === 'TWD' ? `${base} 桃園機場捷運` : base;
    };
    const params = new URLSearchParams({
      api: '1',
      origin: place(fromName),
      destination: place(toName),
      travelmode: 'transit',
    });
    return `https://www.google.com/maps/dir/?${params}`;
  }

  function renderTimeline(day) {
    const items = [
      ...day.events.map((event, i) => ({ kind: 'event', at: startMinutes(event.time), order: i, event })),
      ...routesForDay(day).map((route, i) => ({ kind: 'route', at: startMinutes(route.time), order: 100 + i, route })),
    ].sort((a, b) => a.at - b.at || a.order - b.order);

    return `<ol class="timeline">
      ${items.map((item) => {
        if (item.kind === 'route') {
          return `<li class="tl-item tl-move" data-at="${item.at}">
            <div class="tl-time"><strong>${esc(item.route.time || '')}</strong><em class="tl-now-badge" hidden></em></div>
            <div class="tl-body">${renderRouteCard(item.route, false)}</div>
          </li>`;
        }
        const { start, end } = splitTime(item.event.time);
        return `<li class="tl-item tl-event" data-at="${item.at}">
          <div class="tl-time"><strong${/\d/.test(start) ? '' : ' class="is-text"'}>${esc(start)}</strong>${end ? `<span>${esc(end)}</span>` : ''}<em class="tl-now-badge" hidden></em></div>
          <div class="tl-body">${renderEventCard(item.event)}</div>
        </li>`;
      }).join('')}
    </ol>
    ${day.backup?.length ? `
      <details class="backup-plan">
        <summary>
          <span class="backup-icon" aria-hidden="true">⚠︎</span>
          <span>Rencana B kalau ada masalah</span>
          <span class="backup-count">${day.backup.length}</span>
        </summary>
        <ul>${day.backup.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>
      </details>` : ''}`;
  }

  // Tandai agenda yang sedang/akan berlangsung (hanya di tanggal hari ini)
  function markNow() {
    const items = [...document.querySelectorAll('.timeline .tl-item')];
    if (!items.length) return;
    const isToday = state.activeDay === localToday();
    const now = localNowMinutes();
    let currentIdx = -1;
    if (isToday) {
      items.forEach((li, i) => {
        const at = Number(li.dataset.at);
        if (at >= 0 && at <= now) currentIdx = i;
      });
    }
    items.forEach((li, i) => {
      const badge = li.querySelector('.tl-now-badge');
      const isCurrent = isToday && i === currentIdx;
      const isNext = isToday && i === currentIdx + 1;
      li.classList.toggle('is-past', isToday && i < currentIdx);
      li.classList.toggle('is-current', isCurrent);
      li.classList.toggle('is-next', isNext && !isCurrent);
      if (badge) {
        badge.hidden = !(isCurrent || isNext);
        badge.textContent = isCurrent ? 'Sekarang' : isNext ? 'Berikut' : '';
      }
    });
    // Buka otomatis agenda yang sedang berjalan (atau yang pertama kalau belum mulai)
    if (isToday) {
      const openIdx = Math.max(0, currentIdx);
      const openKey = `${state.activeDay}:${openIdx}`;
      if (state.autoOpened !== openKey) {
        state.autoOpened = openKey;
        const card = items[openIdx]?.querySelector('details.fold');
        if (card) card.open = true;
      }
    }
    if (isToday && !state.didAutoScroll) {
      state.didAutoScroll = true;
      const target = items[Math.max(0, currentIdx)];
      if (currentIdx > 0) target?.scrollIntoView({ block: 'center' });
    }
  }

  // SOS view
  function telHref(raw) {
    return `tel:${String(raw || '').replace(/[^\d+]/g, '')}`;
  }

  function renderStayCard() {
    const s = state.sos;
    const hasStay = Boolean(s.nameJa || s.address || s.name);
    if (!state.sosEditing && !hasStay) {
      return `<section class="stay-card stay-empty">
        <div class="sos-form-head">
          <strong>Kartu penginapan belum diisi</strong>
          <span>Isi alamat penginapan supaya bisa ditunjukkan ke sopir taksi atau petugas.</span>
        </div>
        <button type="button" class="btn-primary" data-sos-edit>Isi sekarang</button>
      </section>`;
    }
    if (state.sosEditing) {
      return `<form class="sos-form" id="sos-form">
        <div class="sos-form-head">
          <strong>Kartu Penginapan & Data Penting</strong>
          <span>Tersimpan di HP ini saja</span>
        </div>
        ${sosFields.map((f) => `
          <label class="sos-field">
            <span>${esc(f.label)}</span>
            ${f.multiline
              ? `<textarea name="${f.key}" rows="2" placeholder="${esc(f.placeholder)}"${f.lang ? ` lang="${f.lang}"` : ''}>${esc(s[f.key] || '')}</textarea>`
              : `<input name="${f.key}" type="${f.type || 'text'}" placeholder="${esc(f.placeholder)}" value="${esc(s[f.key] || '')}"${f.lang ? ` lang="${f.lang}"` : ''} autocomplete="off">`}
          </label>`).join('')}
        <div class="sos-form-actions">
          <button type="submit" class="btn-primary">Simpan</button>
          <button type="button" class="btn-secondary" data-sos-cancel>Batal</button>
        </div>
      </form>`;
    }

    const showText = [s.nameJa || s.name, s.address].filter(Boolean).join('\n');
    const rows = [
      ['Telepon', s.phone, true],
      ['Booking penginapan', s.hotelBooking],
      ['Booking EVA Air', s.flightBooking],
      ['Asuransi', s.insurance],
      ['Klaim asuransi', s.insurancePhone, true],
      ['Keluarga', s.family],
    ].filter(([, v]) => v);

    return `<section class="stay-card">
      <span class="stay-kicker">Tunjukkan ke sopir taksi / petugas</span>
      <button type="button" class="stay-main" data-zoom-kanji="${esc(showText)}" data-zoom-reading="${esc(s.name || '')}" data-zoom-label="Tolong antar saya ke sini" data-zoom-note="ここに行きたいです。(Koko ni ikitai desu — Saya mau ke sini)">
        ${s.nameJa ? `<strong lang="ja">${esc(s.nameJa)}</strong>` : ''}
        ${s.name ? `<span class="stay-latin">${esc(s.name)}</span>` : ''}
        ${s.address ? `<span class="stay-address" lang="ja">${esc(s.address)}</span>` : ''}
        <span class="stay-zoom">Ketuk untuk perbesar ⤢</span>
      </button>
      ${rows.length ? `<dl class="stay-rows">${rows.map(([k, v, isTel]) => `
        <div><dt>${esc(k)}</dt><dd>${isTel ? `<a href="${telHref(v)}">${esc(v)}</a>` : esc(v)}</dd></div>`).join('')}
      </dl>` : ''}
      <button type="button" class="btn-secondary stay-edit" data-sos-edit>Ubah data</button>
    </section>`;
  }

  function renderSos() {
    const groups = [...new Set((trip.emergency || []).map((e) => e.group))];
    const offlineReady = Boolean(navigator.serviceWorker?.controller);
    return `
      <div class="sos-hero">
        <h2>Darurat & Bantuan</h2>
        <p>Polisi <a href="tel:110">110</a> · Ambulans <a href="tel:119">119</a> — berlaku di Jepang & Taiwan, gratis.</p>
      </div>

      ${renderStayCard()}

      <h3 class="section-title">Nomor penting</h3>
      ${groups.map((g) => `
        <div class="contact-group">
          <span class="contact-group-title">${esc(g)}</span>
          ${(trip.emergency || []).filter((e) => e.group === g).map((e) => `
            <a class="contact-row" href="${telHref(e.tel || e.number)}">
              <span class="contact-text">
                <strong>${esc(e.label)}</strong>
                <span>${esc(e.note)}</span>
              </span>
              <span class="contact-number">${esc(e.number)}</span>
            </a>`).join('')}
        </div>`).join('')}

      <h3 class="section-title">Frasa darurat <span>ketuk untuk perbesar & tunjukkan</span></h3>
      <div class="phrase-list">
        ${(trip.phrases || []).map((p) => `
          <button type="button" class="phrase-card" data-zoom-kanji="${esc(p.text)}" data-zoom-reading="${esc(p.reading)}" data-zoom-label="${esc(p.meaning)}">
            <span class="phrase-meaning">${esc(p.meaning)}${p.area === 'Taiwan' ? ' <em>Taiwan</em>' : ''}</span>
            <strong lang="${esc(p.lang)}">${esc(p.text)}</strong>
            <span class="phrase-reading">${esc(p.reading)}</span>
          </button>`).join('')}
      </div>

      <h3 class="section-title">Kalau terjadi…</h3>
      <div class="stack">
        ${(trip.situations || []).map((s) => `
          <details class="situation">
            <summary>${esc(s.title)}</summary>
            <ol>${s.steps.map((step) => `<li>${esc(step)}</li>`).join('')}</ol>
          </details>`).join('')}
      </div>

      <p class="footnote offline-note">${offlineReady
        ? '✓ App ini sudah tersimpan dan bisa dibuka tanpa internet.'
        : 'Buka app ini sekali saat online supaya tersimpan untuk dipakai tanpa internet.'}</p>
    `;
  }

  // Views
  function renderItinerary() {
    const day = trip.days.find(({ id }) => id === state.activeDay) || trip.days[0];
    state.autoOpened = '';

    return `
      <div class="day-strip-wrap">
        <div class="day-strip" role="tablist" aria-label="Pilih tanggal perjalanan">
          ${trip.days.map((d) => {
            const active = d.id === day.id;
            return `<button type="button" role="tab" class="day-pill${active ? ' is-active' : ''}" data-day="${esc(d.id)}" aria-selected="${active}">
              <span>${esc(shortWeekday(d.weekday))}</span>
              <strong>${esc(d.label)}</strong>
            </button>`;
          }).join('')}
        </div>
      </div>

      <div class="day-header">
        <h2>${esc(day.weekday)}, ${esc(day.label)}</h2>
        <button type="button" class="text-btn" data-toggle-all aria-pressed="false">Buka semua</button>
      </div>

      ${renderTimeline(day)}
    `;
  }

  function filteredRoutes() {
    const q = state.routeQuery.trim().toLocaleLowerCase('id');
    return trip.routes.filter((route) => {
      let filterOk = true;
      if (state.routeFilter === 'taiwan') {
        filterOk = route.currency === 'TWD';
      } else if (state.routeFilter !== 'all') {
        const day = trip.days.find(({ id }) => id === state.routeFilter);
        filterOk = Boolean(day && route.date.includes(day.routeDay));
      }
      if (!filterOk) return false;
      if (!q) return true;
      return [route.date, route.segment, route.service, route.line, route.direction, route.from, route.to, route.tip]
        .some((v) => v.toLocaleLowerCase('id').includes(q));
    });
  }

  function renderRoutesList() {
    const container = document.querySelector('#routes-results');
    if (!container) return;
    const list = filteredRoutes();
    if (!list.length) {
      container.innerHTML = `<div class="empty-state">Tidak ada rute yang cocok.</div>`;
      return;
    }
    const groups = new Map();
    list.forEach((route) => {
      const groupName = route.date.split(' · ')[0];
      if (!groups.has(groupName)) groups.set(groupName, []);
      groups.get(groupName).push(route);
    });

    container.innerHTML = [...groups.entries()]
      .map(([groupName, routes]) => `
        <h3 class="route-group-title">${esc(groupName)} (${routes.length})</h3>
        <div class="stack">${routes.map((r) => renderRouteCard(r, true)).join('')}</div>
      `)
      .join('');
  }

  function renderRoutes() {
    const daysWithRoutes = trip.days.filter((day) => routesForDay(day).length > 0);
    return `
      <div class="controls-bar">
        <div class="search-box">
          <label class="visually-hidden" for="route-search">Cari stasiun atau rute</label>
          <input class="search-input" id="route-search" type="search" autocomplete="off" placeholder="Cari stasiun, kuil, bus, atau kode (misal M22, Nara)..." value="${esc(state.routeQuery)}">
        </div>
        <div class="day-strip" role="group" aria-label="Filter rute">
          <button type="button" class="day-pill${state.routeFilter === 'all' ? ' is-active' : ''}" data-route-filter="all"><span>Semua</span><strong>${trip.routes.length} rute</strong></button>
          ${daysWithRoutes.map((d) => `<button type="button" class="day-pill${state.routeFilter === d.id ? ' is-active' : ''}" data-route-filter="${esc(d.id)}"><span>${esc(shortWeekday(d.weekday))}</span><strong>${esc(d.label)}</strong></button>`).join('')}
          <button type="button" class="day-pill${state.routeFilter === 'taiwan' ? ' is-active' : ''}" data-route-filter="taiwan"><span>Transit</span><strong>Taiwan</strong></button>
        </div>
      </div>
      <div id="routes-results"></div>
    `;
  }

  function filteredKanji() {
    const q = state.kanjiQuery.trim().toLocaleLowerCase('id');
    return trip.kanji.filter((item) => {
      const areaLower = item.area.toLocaleLowerCase('id');
      const areaMatch =
        state.kanjiFilter === 'all' ||
        (state.kanjiFilter === 'taiwan' ? areaLower.includes('taiwan') : areaLower.includes('jepang'));
      if (!areaMatch) return false;
      if (!q) return true;
      return [item.area, item.word, item.reading, item.meaning, item.usage]
        .some((v) => v.toLocaleLowerCase('id').includes(q));
    });
  }

  function renderKanjiResults() {
    const target = document.querySelector('#kanji-results');
    if (!target) return;
    const results = filteredKanji();
    if (!results.length) {
      target.innerHTML = `<div class="empty-state" style="grid-column: 1 / -1">Istilah tidak ditemukan. Coba kata lain.</div>`;
      return;
    }
    target.innerHTML = results.map((item) => {
      const isTw = item.area.toLocaleLowerCase('id').includes('taiwan');
      return `<button type="button" class="kanji-card" data-zoom-kanji="${esc(item.word)}" data-zoom-reading="${esc(item.reading)} — ${esc(item.meaning)}" data-zoom-label="${esc(item.area)}" data-zoom-note="${esc(item.usage)}">
        <span class="kanji-word" lang="${isTw ? 'zh-Hant' : 'ja'}">${esc(item.word)}</span>
        <span class="kanji-meaning">${esc(item.meaning)}</span>
        <span class="kanji-reading">${esc(item.reading)}${isTw ? ' <em class="kanji-tag is-tw">Taiwan</em>' : ''}</span>
      </button>`;
    }).join('');
  }

  function renderKanji() {
    return `
      <div class="controls-bar">
        <div class="search-box">
          <label class="visually-hidden" for="kanji-search">Cari kanji atau arti</label>
          <input class="search-input" id="kanji-search" type="search" autocomplete="off" placeholder="Cari kanji, cara baca, atau arti (misal pintu keluar, ekspres, loker)..." value="${esc(state.kanjiQuery)}">
        </div>
        <div class="filter-strip" role="group" aria-label="Pilih negara kamus">
          ${[
            ['all', `Semua (${trip.kanji.length})`],
            ['jepang', 'Jepang'],
            ['taiwan', 'Taiwan'],
          ].map(([val, label]) => `<button type="button" class="chip-btn${state.kanjiFilter === val ? ' is-active' : ''}" data-kanji-filter="${val}">${label}</button>`).join('')}
        </div>
      </div>
      <div class="kanji-list" id="kanji-results"></div>
    `;
  }

  function renderChecklist() {
    const done = state.completed.size;
    const total = trip.checklist.length;
    const pct = total ? Math.round((done / total) * 100) : 0;

    return `
      <div class="progress-card">
        <div class="progress-row">
          <strong>Checklist Persiapan</strong>
          <span data-progress-label>${done} dari ${total} selesai (${pct}%)</span>
        </div>
        <div class="progress-track" aria-hidden="true">
          <div class="progress-fill" data-progress-fill style="width:${pct}%"></div>
        </div>
      </div>

      <div class="stack">
        ${trip.checklist.map((item, index) => {
          const checked = state.completed.has(index);
          return `<label class="check-item${checked ? ' is-done' : ''}">
            <input type="checkbox" data-check-index="${index}"${checked ? ' checked' : ''}>
            <div>
              <span class="check-title">${esc(item.title)}</span>
              <span class="check-when">${esc(item.when)}</span>
              <p class="check-detail">${esc(item.detail)}</p>
            </div>
          </label>`;
        }).join('')}
      </div>
    `;
  }

  function updateBudgetDOM() {
    const people = Math.max(1, Number(state.people) || 1);
    const grand = totalIDR(people);
    const perPerson = totalIDR(1);

    const grandEl = document.querySelector('[data-grand-total]');
    const subEl = document.querySelector('[data-grand-sub]');
    const peopleEl = document.querySelector('[data-people-val]');
    const jpyTotalEl = document.querySelector('[data-jpy-total]');
    const twdTotalEl = document.querySelector('[data-twd-total]');

    if (grandEl) grandEl.textContent = fmtIDR(grand);
    if (subEl) {
      subEl.textContent = people > 1
        ? `${fmtIDR(perPerson)} / orang · ${people} orang`
        : 'Untuk 1 orang';
    }
    if (peopleEl) peopleEl.textContent = String(people);
    if (jpyTotalEl) jpyTotalEl.textContent = fmtCurrency(amountFor('JPY') * people, 'JPY');
    if (twdTotalEl) twdTotalEl.textContent = fmtCurrency(amountFor('TWD') * people, 'TWD');

    trip.budget.items.forEach((item, idx) => {
      const idrEl = document.querySelector(`[data-row-idr="${idx}"]`);
      const fxEl = document.querySelector(`[data-row-fx="${idx}"]`);
      if (idrEl) idrEl.textContent = fmtIDR(item.amount * people * rateFor(item.currency));
      if (fxEl) fxEl.textContent = fmtCurrency(item.amount * people, item.currency);
    });
  }

  function renderBudget() {
    const people = state.people;
    const grand = totalIDR(people);
    const perPerson = totalIDR(1);

    return `
      <section class="budget-hero" aria-label="Total biaya transport">
        <span class="budget-hero-label">Total Estimasi Kereta &amp; Bus</span>
        <strong class="budget-hero-total" data-grand-total>${fmtIDR(grand)}</strong>
        <span class="budget-hero-sub" data-grand-sub>${people > 1 ? `${fmtIDR(perPerson)} / orang · ${people} orang` : 'Untuk 1 orang'}</span>

        <div class="budget-subtotals">
          <div class="subtotal-box">
            <span>Jepang (JPY)</span>
            <strong data-jpy-total>${fmtCurrency(amountFor('JPY') * people, 'JPY')}</strong>
          </div>
          <div class="subtotal-box">
            <span>Taiwan (TWD)</span>
            <strong data-twd-total>${fmtCurrency(amountFor('TWD') * people, 'TWD')}</strong>
          </div>
        </div>
      </section>

      <section class="budget-controls" aria-label="Pengaturan hitungan">
        <div class="control-card">
          <div class="control-label-row">
            <label>Jumlah orang</label>
          </div>
          <div class="stepper">
            <button type="button" class="stepper-btn" data-people-step="-1" aria-label="Kurangi orang">−</button>
            <span class="stepper-value" data-people-val>${people}</span>
            <button type="button" class="stepper-btn" data-people-step="1" aria-label="Tambah orang">+</button>
          </div>
        </div>

        <div class="control-card">
          <div class="control-label-row">
            <label for="rate-jpy">Kurs 1 JPY (Rp)</label>
            <a class="control-link" href="https://www.google.com/finance/quote/JPY-IDR" target="_blank" rel="noopener noreferrer">Cek ↗</a>
          </div>
          <input class="rate-input" id="rate-jpy" type="number" min="0" step="0.01" inputmode="decimal" data-budget-rate="jpyRate" value="${esc(state.jpyRate)}">
        </div>

        <div class="control-card">
          <div class="control-label-row">
            <label for="rate-twd">Kurs 1 TWD (Rp)</label>
            <a class="control-link" href="https://www.google.com/finance/quote/TWD-IDR" target="_blank" rel="noopener noreferrer">Cek ↗</a>
          </div>
          <input class="rate-input" id="rate-twd" type="number" min="0" step="0.01" inputmode="decimal" data-budget-rate="twdRate" value="${esc(state.twdRate)}">
        </div>
      </section>

      <div class="budget-list">
        ${trip.budget.items.map((item, idx) => `
          <div class="budget-row">
            <span class="budget-row-title">${esc(item.label)}</span>
            <div class="budget-row-amounts">
              <span class="budget-row-idr" data-row-idr="${idx}">${fmtIDR(item.amount * people * rateFor(item.currency))}</span>
              <span class="budget-row-foreign" data-row-fx="${idx}">${fmtCurrency(item.amount * people, item.currency)}</span>
            </div>
          </div>
        `).join('')}
      </div>

      <p class="footnote">Khusus transport darat sesuai jadwal (belum termasuk pesawat, makan, tiket wisata, &amp; transport Kobe 5 Des / Kyoto 6 Des — lihat guide masing-masing). Kurs awal ${esc(trip.budget.rateSource)} per ${esc(rateDateLabel)}.</p>
    `;
  }

  // Tab "Siap": checklist & biaya dalam satu tab
  function renderPrep() {
    const done = state.completed.size;
    const total = trip.checklist.length;
    const tabs = [
      ['guide', 'Panduan'],
      ['checklist', `Checklist <span class="segment-count">${done}/${total}</span>`],
      ['budget', 'Biaya'],
    ];
    const body = { guide: renderGuides, checklist: renderChecklist, budget: renderBudget }[state.prepTab] || renderGuides;
    return `
      <div class="segment" role="tablist" aria-label="Persiapan">
        ${tabs.map(([key, label]) => `<button type="button" role="tab" class="segment-btn${state.prepTab === key ? ' is-active' : ''}" data-prep-tab="${key}" aria-selected="${state.prepTab === key}">${label}</button>`).join('')}
      </div>
      ${body()}
    `;
  }

  function renderGuides() {
    return `<div class="stack">
      ${(trip.guides || []).map((g) => {
        let n = 0;
        return `<details class="guide-card">
          <summary>
            <span class="guide-tag${g.tag === 'Taiwan' ? ' is-tw' : ''}">${esc(g.tag)}</span>
            <strong class="guide-title">${esc(g.title)}</strong>
            <span class="guide-when">${esc(g.when)}</span>
          </summary>
          <div class="guide-body">
            <p class="guide-summary">${esc(g.summary)}</p>
            ${g.sections.map((s) => `
              <h4 class="guide-heading">${esc(s.heading)}</h4>
              <ol class="guide-steps">
                ${s.steps.map((step) => `<li><span class="step-num">${++n}</span><span>${esc(step)}</span></li>`).join('')}
              </ol>`).join('')}
            ${g.warning ? `<p class="route-tip is-important"><strong>Penting:</strong> ${esc(g.warning)}</p>` : ''}
            ${g.link ? `<a class="btn-secondary guide-link" href="${esc(g.link.url)}" target="_blank" rel="noopener noreferrer">${esc(g.link.label)} ↗</a>` : ''}
          </div>
        </details>`;
      }).join('')}
    </div>`;
  }

  function render() {
    const views = {
      itinerary: renderItinerary,
      routes: renderRoutes,
      kanji: renderKanji,
      checklist: renderPrep,
      sos: renderSos,
    };

    main.innerHTML = views[state.view]();

    document.querySelectorAll('[data-view]').forEach((btn) => {
      const active = btn.dataset.view === state.view;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-current', active ? 'page' : 'false');
    });

    if (state.view === 'itinerary') {
      requestAnimationFrame(() => {
        document.querySelector('.day-pill.is-active')?.scrollIntoView({
          block: 'nearest',
          inline: 'center',
        });
        markNow();
      });
    } else if (state.view === 'routes') {
      renderRoutesList();
    } else if (state.view === 'kanji') {
      renderKanjiResults();
    }

    updateBadges();
  }

  // Modal helpers
  function openKanjiModal({ kanji, reading, label, note }) {
    if (!modal) return;
    state.modalCopyValue = kanji;
    modalText.textContent = kanji;
    modalReading.textContent = reading || '';
    modalReading.hidden = !reading;
    modalLabel.textContent = label || 'Tunjuk ke Petugas / Papan';
    if (note) {
      modalNote.textContent = note;
      modalNote.hidden = false;
    } else {
      modalNote.hidden = true;
    }
    const mapsQuery = kanji.includes('\n')
      ? kanji.split('\n').slice(-1)[0].trim()
      : kanji.replace(/〜/g, '').split('·')[0].split('→')[0].trim();
    modalMapsLink.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`;
    modal.hidden = false;
  }

  function closeKanjiModal() {
    if (modal) modal.hidden = true;
  }

  // Toast & Copy
  let toastTimer;
  function showToast(msg) {
    const toast = document.querySelector('.toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 2000);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.append(area);
        area.select();
        document.execCommand('copy');
        area.remove();
      }
      showToast(`Disalin: ${text}`);
    } catch {
      showToast('Gagal menyalin teks.');
    }
  }

  // Event Listeners
  document.addEventListener('click', (event) => {
    if (event.target.closest('#theme-toggle')) {
      toggleTheme();
      return;
    }

    if (event.target.closest('[data-close-modal]')) {
      closeKanjiModal();
      return;
    }

    if (event.target.closest('#modal-copy-btn')) {
      if (state.modalCopyValue) copyText(state.modalCopyValue);
      return;
    }

    const zoomTrigger = event.target.closest('[data-zoom-kanji]');
    if (zoomTrigger) {
      openKanjiModal({
        kanji: zoomTrigger.dataset.zoomKanji,
        reading: zoomTrigger.dataset.zoomReading,
        label: zoomTrigger.dataset.zoomLabel,
        note: zoomTrigger.dataset.zoomNote,
      });
      return;
    }

    const toggleAll = event.target.closest('[data-toggle-all]');
    if (toggleAll) {
      const open = toggleAll.getAttribute('aria-pressed') !== 'true';
      document.querySelectorAll('.timeline details.fold').forEach((d) => {
        d.open = open;
      });
      toggleAll.setAttribute('aria-pressed', String(open));
      toggleAll.textContent = open ? 'Tutup semua' : 'Buka semua';
      return;
    }

    const prepBtn = event.target.closest('[data-prep-tab]');
    if (prepBtn) {
      state.prepTab = prepBtn.dataset.prepTab;
      render();
      return;
    }

    if (event.target.closest('[data-sos-edit]')) {
      state.sosEditing = true;
      render();
      return;
    }

    if (event.target.closest('[data-sos-cancel]')) {
      state.sosEditing = false;
      render();
      return;
    }

    const viewBtn = event.target.closest('[data-view]');
    if (viewBtn) {
      state.view = viewBtn.dataset.view;
      window.scrollTo({ top: 0, behavior: 'instant' });
      render();
      return;
    }

    const dayBtn = event.target.closest('[data-day]');
    if (dayBtn) {
      state.activeDay = dayBtn.dataset.day;
      render();
      return;
    }

    const routeFilterBtn = event.target.closest('[data-route-filter]');
    if (routeFilterBtn) {
      state.routeFilter = routeFilterBtn.dataset.routeFilter;
      document.querySelectorAll('[data-route-filter]').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.routeFilter === state.routeFilter);
      });
      renderRoutesList();
      return;
    }

    const kanjiFilterBtn = event.target.closest('[data-kanji-filter]');
    if (kanjiFilterBtn) {
      state.kanjiFilter = kanjiFilterBtn.dataset.kanjiFilter;
      document.querySelectorAll('[data-kanji-filter]').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.kanjiFilter === state.kanjiFilter);
      });
      renderKanjiResults();
      return;
    }

    const stepBtn = event.target.closest('[data-people-step]');
    if (stepBtn) {
      const delta = Number(stepBtn.dataset.peopleStep);
      state.people = Math.max(1, state.people + delta);
      saveLocal();
      updateBudgetDOM();
    }
  });

  document.addEventListener('input', (event) => {
    if (event.target.id === 'route-search') {
      state.routeQuery = event.target.value;
      renderRoutesList();
      return;
    }

    if (event.target.id === 'kanji-search') {
      state.kanjiQuery = event.target.value;
      renderKanjiResults();
      return;
    }

    const rateInput = event.target.closest('[data-budget-rate]');
    if (rateInput) {
      const val = Number(rateInput.value);
      state[rateInput.dataset.budgetRate] = Number.isFinite(val) && val >= 0 ? val : 0;
      saveLocal();
      updateBudgetDOM();
    }
  });

  document.addEventListener('change', (event) => {
    const check = event.target.closest('[data-check-index]');
    if (!check) return;
    const idx = Number(check.dataset.checkIndex);
    if (check.checked) state.completed.add(idx);
    else state.completed.delete(idx);

    check.closest('.check-item')?.classList.toggle('is-done', check.checked);
    const done = state.completed.size;
    const total = trip.checklist.length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    const label = document.querySelector('[data-progress-label]');
    const fill = document.querySelector('[data-progress-fill]');
    if (label) label.textContent = `${done} dari ${total} selesai (${pct}%)`;
    if (fill) fill.style.width = `${pct}%`;

    saveLocal();
    updateBadges();
  });

  document.addEventListener('submit', (event) => {
    if (event.target.id !== 'sos-form') return;
    event.preventDefault();
    const data = new FormData(event.target);
    sosFields.forEach(({ key }) => {
      state.sos[key] = String(data.get(key) || '').trim();
    });
    try {
      localStorage.setItem(sosKey, JSON.stringify(state.sos));
      showToast('Data penginapan tersimpan.');
    } catch {
      showToast('Gagal menyimpan — screenshot kartu ini sebagai cadangan.');
    }
    state.sosEditing = false;
    render();
  });

  // Perbarui penanda "Sekarang" tiap menit & saat app dibuka lagi
  setInterval(() => {
    if (state.view === 'itinerary') markNow();
  }, 60 * 1000);

  let lastSeenDay = localToday();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || state.view !== 'itinerary') return;
    const today = localToday();
    const dateChanged = today !== lastSeenDay;
    lastSeenDay = today;
    if (dateChanged && trip.days.some(({ id }) => id === today)) {
      state.activeDay = today;
      state.didAutoScroll = false;
      render();
    } else {
      markNow();
    }
  });

  // Mode offline
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        /* Offline mode unavailable */
      });
    });
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && modal && !modal.hidden) {
      closeKanjiModal();
    }
  });

  render();
})();
