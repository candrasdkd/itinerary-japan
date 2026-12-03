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
    { key: 'nameJa', group: 'Penginapan', label: 'Nama penginapan (huruf Jepang)', placeholder: 'contoh: ホテル〇〇 新今宮', lang: 'ja' },
    { key: 'name', group: 'Penginapan', label: 'Nama penginapan (latin)', placeholder: 'contoh: Hotel XX Shin-Imamiya' },
    { key: 'address', group: 'Penginapan', label: 'Alamat (huruf Jepang, salin dari e-mail booking)', placeholder: '大阪府大阪市浪速区…', lang: 'ja', multiline: true },
    { key: 'phone', group: 'Penginapan', label: 'Telepon penginapan', placeholder: '+81-6-…', type: 'tel' },
    { key: 'hotelBooking', group: 'Penerbangan & Asuransi', label: 'Nomor booking penginapan', placeholder: 'Kode reservasi hotel' },
    { key: 'flightBooking', group: 'Penerbangan & Asuransi', label: 'Kode booking EVA Air (PNR)', placeholder: '6 huruf/angka' },
    { key: 'insurance', group: 'Penerbangan & Asuransi', label: 'Asuransi: nama & nomor polis', placeholder: 'Nama asuransi · No. polis' },
    { key: 'insurancePhone', group: 'Penerbangan & Asuransi', label: 'Hotline klaim asuransi', placeholder: '+62-…', type: 'tel' },
    { key: 'family', group: 'Kontak Darurat', label: 'Kontak keluarga di Indonesia', placeholder: 'Nama · +62-…' },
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
    sosContactFilter: 'all',
    sosPhraseFilter: 'all',
    prepTab: 'guide',
    didAutoScroll: false,
    itineraryCompact: true,
    routesCompact: true,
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

  const DAY_META = {
    '2026-12-04': { tag: 'CGK→TPE', summary: 'Keberangkatan & Transit Malam Taipei' },
    '2026-12-05': { tag: 'KIX·Kobe', summary: 'Tiba di Osaka, Titip Koper & Jalan ke Kobe' },
    '2026-12-06': { tag: 'Kyoto', summary: 'Jelajah Seharian di Kyoto' },
    '2026-12-07': { tag: 'Nara', summary: 'Day Trip Rusa Nara & Malam Shinsekai' },
    '2026-12-08': { tag: 'Osaka', summary: 'Istana Osaka & Santai Sore di Tenshiba' },
    '2026-12-09': { tag: 'Katsuo-ji', summary: 'Kuil Daruma Katsuo-ji & Area Umeda' },
    '2026-12-10': { tag: 'Namba', summary: 'Kuliner Kuromon, Shinsaibashi & Dotonbori' },
    '2026-12-11': { tag: 'KIX→TW', summary: 'Pulang dari Osaka & Singgah Malam di Taiwan' },
    '2026-12-12': { tag: 'Pulang', summary: 'Penerbangan Pulang Taipei → Jakarta' },
  };

  const HL_RAW_REGEX = /((?:JANGAN|Jangan)\s+[^.,;!()\u2014—]+?(?=\s+karena\b|[.,;!()\u2014—]|$)|SEBELUM\s+check-in\s+bagasi|paling\s+lambat\s+(?:pukul\s*)?\d{1,2}:\d{2}|wajib\s+ditunjukkan)|(\b(?:BR\d{3}|M\d{2}|NK\d{2}|A1[38]|A22|ICOCA|JAVES|TAC|KIX|CGK|TPE)\b|\bExit\s*\d+\b|\bTerminal\s*[123]\b|\bT[123]\b|\d+番(?:のりば|出口)|halte\s+nomor\s+\d+)|(±?(?:¥|NT\$)[\d.,]+)/g;

  function highlightInfo(raw) {
    const str = String(raw ?? '');
    let out = '';
    let last = 0;
    for (const m of str.matchAll(HL_RAW_REGEX)) {
      const idx = m.index ?? 0;
      if (idx > last) out += esc(str.slice(last, idx));
      const [full, warn, code, price] = m;
      if (warn) {
        const trimmed = full.trimEnd();
        out += `<mark class="hl-warn">${esc(trimmed)}</mark>${esc(full.slice(trimmed.length))}`;
      } else if (code) {
        out += `<span class="hl-code">${esc(full)}</span>`;
      } else if (price) {
        out += `<span class="hl-price">${esc(full)}</span>`;
      } else {
        out += esc(full);
      }
      last = idx + full.length;
    }
    if (last < str.length) out += esc(str.slice(last));
    return out;
  }

  function extractReading(raw) {
    const matches = [...String(raw ?? '').matchAll(/\(([^)]+)\)/g)].map((m) => m[1].trim());
    return matches.join(' · ');
  }

  function classifyEvent(event) {
    const t = `${event.title} ${event.area}`;
    if (/penerbangan|eva air|\bbr\d{3}\b/i.test(t)) {
      return { kind: 'flight', icon: '✈️', label: 'Penerbangan' };
    }
    if (/transit|imigrasi|titip koper|ajukan tac|bermalam di bandara|cek terakhir|check-in/i.test(t)) {
      return { kind: 'logistics', icon: '🛂', label: 'Transit & Info Penting' };
    }
    if (/kuliner|makan|pasar|shinsaibashi|dotonbori|outlets/i.test(t)) {
      return { kind: 'culinary', icon: '🍜', label: 'Kuliner & Belanja' };
    }
    return { kind: 'spot', icon: '⛩️', label: 'Wisata' };
  }

  function parseFactChips(hours) {
    if (!hours) return [];
    return String(hours)
      .split(/\s*·\s*/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((seg) => {
        if (/gratis/i.test(seg) && !/¥\d/.test(seg)) return { tone: 'free', icon: '✨', text: seg };
        if (/¥[\d.,]+|tiket|menara:|biskuit/i.test(seg)) return { tone: 'price', icon: '🎟️', text: seg };
        if (/paling lambat|boarding|tutup:/i.test(seg)) return { tone: 'warn', icon: '⏰', text: seg };
        if (/durasi terbang/i.test(seg)) return { tone: 'flight', icon: '✈️', text: seg };
        if (/perjalanan|airport mrt/i.test(seg)) return { tone: 'transit', icon: '🚆', text: seg };
        if (/buka|outlet:|check-in|\d{2}:\d{2}/i.test(seg)) return { tone: 'time', icon: '🕒', text: seg };
        return { tone: 'neutral', icon: '📌', text: seg };
      });
  }

  function classifyRoute(route) {
    const s = `${route.service} ${route.line}`;
    if (route.currency === 'TWD' || /taoyuan airport mrt/i.test(s)) {
      return { theme: 'mrt-blue', icon: '🚝', badge: 'Airport MRT · Jalur Biru' };
    }
    if (/midosuji|midōsuji/i.test(s)) {
      return { theme: 'midosuji', icon: '🚇', badge: 'Metro Midosuji · Jalur Merah' };
    }
    if (/nankai/i.test(s)) {
      return { theme: 'nankai', icon: '🚆', badge: 'Nankai Airport Express' };
    }
    if (/bus|basu/i.test(s)) {
      const is30 = /30/.test(s);
      return { theme: 'bus', icon: '🚌', badge: is30 ? 'Hankyu Bus 30 [直行]' : 'Bus Kota Nara' };
    }
    if (/yamatoji/i.test(s) && /loop/i.test(s)) {
      return { theme: 'jr-green', icon: '🚆', badge: 'JR Loop → Yamatoji Rapid' };
    }
    if (/yamatoji/i.test(s)) {
      return { theme: 'jr-green', icon: '🚆', badge: 'JR Yamatoji Rapid' };
    }
    if (/inner/i.test(s)) {
      return { theme: 'jr-loop', icon: '🚆', badge: 'JR Loop · Inner (内回り)' };
    }
    if (/outer/i.test(s)) {
      return { theme: 'jr-loop', icon: '🚆', badge: 'JR Loop · Outer (外回り)' };
    }
    return { theme: 'jr-loop', icon: '🚆', badge: 'JR Osaka Loop Line' };
  }

  function parseStation(raw) {
    const { main, sub } = splitPair(raw);
    let romaji = sub;
    let code = '';
    const codeMatch = /^(.*?)\s*\/\s*([A-Z]{1,3}\d{1,3})$/.exec(sub);
    if (codeMatch) {
      romaji = codeMatch[1].trim();
      code = codeMatch[2].trim();
    } else if (/halte bus no\.\s*(\d+)/i.test(sub)) {
      const num = /halte bus no\.\s*(\d+)/i.exec(sub)[1];
      code = `Halte ${num}`;
    } else if (/halte depan stasiun/i.test(sub)) {
      code = 'Halte Bus';
    }
    return { kanji: main, romaji, code };
  }

  // Render Cards
  function startMinutes(time) {
    const match = /(\d{1,2}):(\d{2})/.exec(String(time || ''));
    return match ? Number(match[1]) * 60 + Number(match[2]) : -1;
  }

  // Agenda yang melewati tengah malam (mis. 21:00 - 06:30) ikut tampil di hari berikutnya
  function overnightEnd(time) {
    const m = /(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/.exec(String(time || ''));
    if (!m) return '';
    const start = Number(m[1]) * 60 + Number(m[2]);
    const end = Number(m[3]) * 60 + Number(m[4]);
    return end < start ? `${m[3].padStart(2, '0')}:${m[4]}` : '';
  }

  function carriedEvents(day) {
    const prev = trip.days[trip.days.indexOf(day) - 1];
    return prev ? prev.events.filter((event) => overnightEnd(event.time)) : [];
  }

  function renderEventCard(event, carried = false) {
    const pureKanji = event.kanji ? stripRomaji(event.kanji) : '';
    const reading = event.kanji ? extractReading(event.kanji) : '';
    const cat = classifyEvent(event);
    const chips = parseFactChips(event.hours);
    const isOpen = !state.itineraryCompact;

    return `<details class="event-card fold is-${cat.kind}"${isOpen ? ' open' : ''}>
      <summary>
        <div class="card-summary-inner">
          <div class="card-top-bar">
            <span class="time-pill">${esc(carried ? `Sejak semalam · s/d ${overnightEnd(event.time)}` : event.time)}</span>
            <em class="tl-now-badge" hidden></em>
            <span class="cat-badge is-${cat.kind}"><span aria-hidden="true">${cat.icon}</span> ${esc(event.area)}</span>
          </div>
          <strong class="card-title">${esc(event.title)}</strong>
          ${chips.length ? `<div class="fact-chips">
            ${chips.map((c) => `<span class="fact-chip is-${c.tone}"><span aria-hidden="true">${c.icon}</span> ${esc(c.text)}</span>`).join('')}
          </div>` : ''}
        </div>
      </summary>
      <div class="fold-body">
        <p class="event-details">${highlightInfo(event.details)}</p>
        ${event.kanji ? `<button type="button" class="kanji-bar" data-zoom-kanji="${esc(pureKanji)}" data-zoom-reading="${esc(reading || event.kanji)}" data-zoom-label="${esc(event.title)}">
          <span class="kanji-bar-main">
            <span class="kanji-bar-kicker">Tunjuk tulisan lokasi / papan</span>
            <strong class="kanji-bar-word" lang="ja">${esc(pureKanji)}</strong>
            ${reading ? `<span class="kanji-bar-reading">${esc(reading)}</span>` : ''}
          </span>
          <span class="kanji-bar-zoom">Perbesar ⤢</span>
        </button>` : ''}
      </div>
    </details>`;
  }

  function renderRouteCard(route, showDateTag = false) {
    const fromSt = parseStation(route.from);
    const toSt = parseStation(route.to);
    const dir = splitPair(route.direction);
    const service = splitPair(route.service);
    const linePair = splitPair(route.line);
    const timeSlot = splitPair(route.date);
    const lineInfo = classifyRoute(route);
    const isImportant = /penting|jangan/i.test(route.tip);
    const tip = route.tip.replace(/^PENTING:\s*/i, '');
    const slotLabel = showDateTag ? (timeSlot.sub || timeSlot.main) : '';
    const timeBadgeText = [slotLabel, route.time].filter(Boolean).join(' · ');
    const isOpen = showDateTag ? !state.routesCompact : !state.itineraryCompact;
    const langAttr = route.currency === 'TWD' ? 'zh-Hant' : 'ja';

    return `<details class="route-card fold line-${lineInfo.theme}"${isOpen ? ' open' : ''}>
      <summary>
        <div class="card-summary-inner">
          <div class="card-top-bar">
            ${timeBadgeText ? `<span class="time-pill is-transit">${esc(timeBadgeText)}</span>` : ''}
            ${!showDateTag ? '<em class="tl-now-badge" hidden></em>' : ''}
            <span class="line-badge"><span aria-hidden="true">${lineInfo.icon}</span> ${esc(lineInfo.badge)}</span>
          </div>
          <div class="route-title-row">
            <strong class="card-title">${esc(route.segment)}</strong>
            <div class="route-quick-pills">
              <span class="fare-pill">${fmtCurrency(route.fare, route.currency)}</span>
              <span class="dur-pill">${esc(route.duration)}</span>
              ${isImportant ? '<span class="warn-pill" title="Ada catatan penting">⚠️ Penting</span>' : ''}
            </div>
          </div>
          <div class="route-collapsed-preview">
            <span>${fromSt.code ? `<b>${esc(fromSt.code)}</b> ` : ''}${esc(fromSt.romaji || fromSt.kanji)}</span>
            <span aria-hidden="true">→</span>
            <span>${toSt.code ? `<b>${esc(toSt.code)}</b> ` : ''}${esc(toSt.romaji || toSt.kanji)}</span>
            <span class="preview-sep">·</span>
            <span lang="${langAttr}">Peron: <strong>${esc(dir.main)}</strong></span>
          </div>
        </div>
      </summary>
      <div class="fold-body">
        <div class="route-service-bar">
          <strong lang="${langAttr}">${esc(linePair.main)}</strong>
          <span>${esc(service.main)}${service.sub ? ` · ${esc(service.sub)}` : ''}</span>
        </div>

        <div class="station-board">
          <button type="button" class="station-box is-from" data-zoom-kanji="${esc(fromSt.kanji)}" data-zoom-reading="${esc([fromSt.romaji, fromSt.code].filter(Boolean).join(' · '))}" data-zoom-label="Stasiun / Halte Naik" data-zoom-note="${esc(route.segment)}">
            <span class="station-box-top">
              <span class="station-role"><span class="role-dot is-from" aria-hidden="true"></span>Naik</span>
              ${fromSt.code ? `<span class="st-code">${esc(fromSt.code)}</span>` : '<span class="st-zoom-mini" aria-hidden="true">⤢</span>'}
            </span>
            <strong class="station-kanji" lang="${langAttr}">${esc(fromSt.kanji)}</strong>
            ${fromSt.romaji ? `<span class="station-romaji">${esc(fromSt.romaji)}</span>` : ''}
          </button>

          <div class="station-connector" aria-hidden="true">
            <span class="connector-arrow">→</span>
            <span class="connector-dur">${esc(route.duration)}</span>
          </div>

          <button type="button" class="station-box is-to" data-zoom-kanji="${esc(toSt.kanji)}" data-zoom-reading="${esc([toSt.romaji, toSt.code].filter(Boolean).join(' · '))}" data-zoom-label="Stasiun / Halte Turun" data-zoom-note="${esc(route.segment)}">
            <span class="station-box-top">
              <span class="station-role"><span class="role-dot is-to" aria-hidden="true"></span>Turun</span>
              ${toSt.code ? `<span class="st-code">${esc(toSt.code)}</span>` : '<span class="st-zoom-mini" aria-hidden="true">⤢</span>'}
            </span>
            <strong class="station-kanji" lang="${langAttr}">${esc(toSt.kanji)}</strong>
            ${toSt.romaji ? `<span class="station-romaji">${esc(toSt.romaji)}</span>` : ''}
          </button>
        </div>

        <button type="button" class="direction-sign" data-zoom-kanji="${esc(dir.main)}" data-zoom-reading="${esc(dir.sub || route.line)}" data-zoom-label="Arah Kereta / Bus di Papan Peron" data-zoom-note="Dari ${esc(fromSt.kanji)} menuju ${esc(toSt.kanji)}">
          <span class="sign-top">
            <span class="sign-kicker">👀 Cari tulisan ini di papan peron</span>
            <span class="sign-zoom">Perbesar ⤢</span>
          </span>
          <strong class="sign-kanji" lang="${langAttr}">${esc(dir.main)}</strong>
          ${dir.sub ? `<span class="sign-sub">${esc(dir.sub)}</span>` : ''}
        </button>

        <div class="route-note${isImportant ? ' is-important' : ''}">
          <span class="route-note-label">${isImportant ? '⚠️ Perhatikan baik-baik' : '💡 Petunjuk transit & pintu keluar'}</span>
          <p class="route-tip">${highlightInfo(tip)}</p>
        </div>

        <a class="maps-btn" href="${esc(transitMapsUrl(route, fromSt.kanji, toSt.kanji))}" target="_blank" rel="noopener noreferrer">
          <span>🗺️ Jadwal Live &amp; Peron di Google Maps</span>
          <span aria-hidden="true">↗</span>
        </a>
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
      ...carriedEvents(day).map((event, i) => ({ kind: 'event', at: 0, order: i - 50, event, carried: true })),
      ...day.events.map((event, i) => ({ kind: 'event', at: startMinutes(event.time), order: i, event })),
      ...routesForDay(day).map((route, i) => ({ kind: 'route', at: startMinutes(route.time), order: 100 + i, route })),
    ].sort((a, b) => a.at - b.at || a.order - b.order);

    return `<ol class="timeline">
      ${items.map((item) => {
        if (item.kind === 'route') {
          const lineInfo = classifyRoute(item.route);
          return `<li class="tl-item tl-move line-${lineInfo.theme}" data-at="${item.at}">
            <div class="tl-rail" aria-hidden="true"><span class="tl-node is-transit">${lineInfo.icon}</span></div>
            <div class="tl-body">${renderRouteCard(item.route, false)}</div>
          </li>`;
        }
        const cat = classifyEvent(item.event);
        return `<li class="tl-item tl-event is-${cat.kind}" data-at="${item.at}">
          <div class="tl-rail" aria-hidden="true"><span class="tl-node"></span></div>
          <div class="tl-body">${renderEventCard(item.event, item.carried)}</div>
        </li>`;
      }).join('')}
    </ol>
    ${day.backup?.length ? `
      <details class="backup-plan">
        <summary>
          <span class="backup-icon" aria-hidden="true">⚠️</span>
          <span class="backup-title">Plan B · Kalau ada kendala</span>
          <span class="backup-count">${day.backup.length} opsi</span>
        </summary>
        <ul>${day.backup.map((b) => `<li>${highlightInfo(b)}</li>`).join('')}</ul>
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
        badge.textContent = isCurrent ? 'Sekarang' : isNext ? 'Berikutnya' : '';
      }
    });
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

  function sosRegionMeta(group) {
    if (group === 'Jepang') return { code: 'JP', cls: 'is-jp' };
    if (group === 'Taiwan') return { code: 'TW', cls: 'is-tw' };
    return { code: 'ID', cls: 'is-id' };
  }

  function situationIcon(title) {
    const t = String(title || '').toLowerCase();
    if (t.includes('gempa')) {
      return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12h4l3-7 4 14 3-7h6"/></svg>';
    }
    if (t.includes('paspor')) {
      return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M8 17h8"/></svg>';
    }
    if (t.includes('kereta') || t.includes('barang')) {
      return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="14" rx="2"/><path d="M4 11h16M8 21l2-4M16 21l-2-4"/></svg>';
    }
    if (t.includes('sakit') || t.includes('cedera')) {
      return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 6v12M6 12h12"/><rect x="3" y="3" width="18" height="18" rx="4"/></svg>';
    }
    return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>';
  }

  function renderStayCard() {
    const s = state.sos;
    const hasStay = Boolean(s.nameJa || s.address || s.name || s.phone || s.hotelBooking || s.flightBooking || s.insurance || s.insurancePhone || s.family);

    if (!state.sosEditing && !hasStay) {
      return `<section class="stay-card stay-empty" id="sos-stay">
        <div class="stay-empty-body">
          <span class="stay-empty-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/><path d="M9 9h.01M9 13h.01M9 17h.01"/></svg>
          </span>
          <div class="sos-form-head">
            <strong>Kartu Penginapan &amp; Data Penting</strong>
            <span>Simpan alamat Jepang penginapan, PNR EVA Air, polis asuransi, dan kontak keluarga — cukup 1 ketuk untuk ditunjukkan ke sopir taksi atau petugas.</span>
          </div>
        </div>
        <button type="button" class="btn-primary stay-empty-cta" data-sos-edit>
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
          Isi kartu sekarang
        </button>
      </section>`;
    }

    if (state.sosEditing) {
      const formGroups = [...new Set(sosFields.map((f) => f.group))];
      return `<form class="sos-form" id="sos-form">
        <div class="sos-form-top">
          <div class="sos-form-head">
            <strong>Kartu Penginapan &amp; Data Penting</strong>
            <span>Tersimpan offline di HP ini saja, tidak dikirim ke server mana pun.</span>
          </div>
        </div>
        ${formGroups.map((group) => `
          <fieldset class="sos-fieldset">
            <legend>${esc(group)}</legend>
            ${sosFields.filter((f) => f.group === group).map((f) => `
              <label class="sos-field">
                <span>${esc(f.label)}</span>
                ${f.multiline
                  ? `<textarea name="${f.key}" rows="2" placeholder="${esc(f.placeholder)}"${f.lang ? ` lang="${f.lang}"` : ''}>${esc(s[f.key] || '')}</textarea>`
                  : `<input name="${f.key}" type="${f.type || 'text'}" placeholder="${esc(f.placeholder)}" value="${esc(s[f.key] || '')}"${f.lang ? ` lang="${f.lang}"` : ''} autocomplete="off">`}
              </label>`).join('')}
          </fieldset>`).join('')}
        <div class="sos-form-actions">
          <button type="submit" class="btn-primary">Simpan data</button>
          <button type="button" class="btn-secondary" data-sos-cancel>Batal</button>
        </div>
      </form>`;
    }

    const showText = [s.nameJa || s.name, s.address].filter(Boolean).join('\n');
    const hasAddressCard = Boolean(showText);
    const rows = [
      { label: 'Telepon', value: s.phone, type: 'tel' },
      { label: 'Booking penginapan', value: s.hotelBooking, type: 'copy' },
      { label: 'Booking EVA Air', value: s.flightBooking, type: 'copy' },
      { label: 'Asuransi', value: s.insurance, type: 'copy' },
      { label: 'Klaim asuransi', value: s.insurancePhone, type: 'tel' },
      { label: 'Keluarga', value: s.family, type: 'text' },
    ].filter((r) => r.value);

    return `<section class="stay-card is-filled" id="sos-stay">
      <div class="stay-card-header">
        <div class="stay-header-left">
          <span class="stay-badge">Kartu Taksi &amp; Data</span>
          <span class="stay-kicker">Tunjukkan ke sopir / petugas</span>
        </div>
        <button type="button" class="stay-edit-chip" data-sos-edit>Ubah</button>
      </div>
      ${hasAddressCard ? `
        <button type="button" class="stay-main" data-zoom-kanji="${esc(showText)}" data-zoom-reading="${esc(s.name || '')}" data-zoom-label="Tolong antar saya ke sini" data-zoom-note="ここに行きたいです。(Koko ni ikitai desu — Saya mau ke sini)">
          <span class="stay-main-content">
            ${s.nameJa ? `<strong lang="ja">${esc(s.nameJa)}</strong>` : ''}
            ${s.name ? `<span class="stay-latin">${esc(s.name)}</span>` : ''}
            ${s.address ? `<span class="stay-address" lang="ja">${esc(s.address)}</span>` : ''}
          </span>
          <span class="stay-zoom-pill">Perbesar ⤢</span>
        </button>` : ''}
      ${rows.length ? `<dl class="stay-rows">${rows.map((r) => `
        <div class="stay-row">
          <dt>${esc(r.label)}</dt>
          <dd>${r.type === 'tel'
            ? `<a class="stay-tel-link" href="${telHref(r.value)}">${esc(r.value)}</a>`
            : r.type === 'copy'
              ? `<button type="button" class="stay-copy-btn" data-copy-text="${esc(r.value)}" title="Salin">${esc(r.value)} <span class="stay-copy-icon" aria-hidden="true">Salin</span></button>`
              : esc(r.value)}</dd>
        </div>`).join('')}
      </dl>` : ''}
    </section>`;
  }

  function renderSosContactsList() {
    const allContacts = trip.emergency || [];
    const groups = [...new Set(allContacts.map((e) => e.group))]
      .filter((g) => state.sosContactFilter === 'all' || g === state.sosContactFilter);

    return groups.map((g) => {
      const meta = sosRegionMeta(g);
      const items = allContacts.filter((e) => e.group === g);
      return `
        <div class="contact-group">
          <div class="contact-group-head">
            <span class="sos-region-pill ${meta.cls}">${meta.code}</span>
            <span class="contact-group-title">${esc(g)}</span>
            <span class="contact-group-count">${items.length} nomor</span>
          </div>
          ${items.map((e) => `
            <a class="contact-row" href="${telHref(e.tel || e.number)}">
              <span class="contact-text">
                <strong>${esc(e.label)}</strong>
                <span>${esc(e.note)}</span>
              </span>
              <span class="contact-number">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
                ${esc(e.number)}
              </span>
            </a>`).join('')}
        </div>`;
    }).join('');
  }

  function renderSosPhrasesList() {
    const phrases = (trip.phrases || []).filter((p) => (
      state.sosPhraseFilter === 'all' || p.area === state.sosPhraseFilter
    ));

    return phrases.map((p) => {
      const isTw = p.area === 'Taiwan';
      return `
        <button type="button" class="phrase-card" data-zoom-kanji="${esc(p.text)}" data-zoom-reading="${esc(p.reading)}" data-zoom-label="${esc(p.meaning)}">
          <span class="phrase-top">
            <span class="phrase-area ${isTw ? 'is-tw' : 'is-jp'}">${isTw ? 'TW' : 'JP'}</span>
            <span class="phrase-meaning">${esc(p.meaning)}</span>
            <span class="phrase-expand" aria-hidden="true">⤢</span>
          </span>
          <strong lang="${esc(p.lang)}">${esc(p.text)}</strong>
          <span class="phrase-reading">${esc(p.reading)}</span>
        </button>`;
    }).join('');
  }

  function renderSos() {
    const contactGroups = [...new Set((trip.emergency || []).map((e) => e.group))];
    const phraseAreas = [...new Set((trip.phrases || []).map((p) => p.area))];
    const offlineReady = Boolean(navigator.serviceWorker?.controller);

    return `
      <section class="sos-hero" aria-label="Panggilan darurat cepat">
        <div class="sos-hero-top">
          <div class="sos-hero-title">
            <h2>Darurat &amp; Bantuan</h2>
            <p>Berlaku di Jepang &amp; Taiwan · Gratis 24 jam</p>
          </div>
          <span class="sos-offline-pill ${offlineReady ? 'is-ready' : ''}">
            <span class="sos-offline-dot" aria-hidden="true"></span>
            ${offlineReady ? 'Siap offline' : 'Mode online'}
          </span>
        </div>
        <div class="sos-quick-dial">
          <a class="sos-dial-btn is-police" href="tel:110">
            <span class="sos-dial-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
            </span>
            <span class="sos-dial-info">
              <span class="sos-dial-num">110</span>
              <span class="sos-dial-label">Polisi</span>
            </span>
            <span class="sos-dial-cta">Hubungi ↗</span>
          </a>
          <a class="sos-dial-btn is-medical" href="tel:119">
            <span class="sos-dial-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6v12M6 12h12"/><rect x="3" y="3" width="18" height="18" rx="4"/></svg>
            </span>
            <span class="sos-dial-info">
              <span class="sos-dial-num">119</span>
              <span class="sos-dial-label">Ambulans &amp; Damkar</span>
            </span>
            <span class="sos-dial-cta">Hubungi ↗</span>
          </a>
        </div>
      </section>

      <nav class="sos-jump-bar" aria-label="Lompat ke bagian SOS">
        <button type="button" class="sos-jump-chip" data-sos-jump="sos-stay">Penginapan</button>
        <button type="button" class="sos-jump-chip" data-sos-jump="sos-contacts">Nomor</button>
        <button type="button" class="sos-jump-chip" data-sos-jump="sos-phrases">Frasa</button>
        <button type="button" class="sos-jump-chip" data-sos-jump="sos-situations">Situasi</button>
      </nav>

      ${renderStayCard()}

      <section class="sos-section" id="sos-contacts">
        <div class="sos-section-head">
          <h3 class="section-title">Nomor penting</h3>
          <div class="sos-filter-row" role="group" aria-label="Filter negara nomor penting">
            <button type="button" class="sos-filter-pill ${state.sosContactFilter === 'all' ? 'is-active' : ''}" data-sos-contact-filter="all">Semua</button>
            ${contactGroups.map((g) => `
              <button type="button" class="sos-filter-pill ${state.sosContactFilter === g ? 'is-active' : ''}" data-sos-contact-filter="${esc(g)}">${esc(g)}</button>`).join('')}
          </div>
        </div>
        <div id="sos-contacts-list">${renderSosContactsList()}</div>
      </section>

      <section class="sos-section" id="sos-phrases">
        <div class="sos-section-head">
          <h3 class="section-title">Frasa darurat <span>ketuk untuk perbesar</span></h3>
          <div class="sos-filter-row" role="group" aria-label="Filter bahasa frasa darurat">
            <button type="button" class="sos-filter-pill ${state.sosPhraseFilter === 'all' ? 'is-active' : ''}" data-sos-phrase-filter="all">Semua</button>
            ${phraseAreas.map((area) => `
              <button type="button" class="sos-filter-pill ${state.sosPhraseFilter === area ? 'is-active' : ''}" data-sos-phrase-filter="${esc(area)}">${esc(area)}</button>`).join('')}
          </div>
        </div>
        <div class="phrase-list" id="sos-phrases-list">${renderSosPhrasesList()}</div>
      </section>

      <section class="sos-section" id="sos-situations">
        <h3 class="section-title">Kalau terjadi… <span>ketuk untuk langkah cepat</span></h3>
        <div class="stack">
          ${(trip.situations || []).map((s) => `
            <details class="situation">
              <summary>
                <span class="situation-icon">${situationIcon(s.title)}</span>
                <span class="situation-title">${esc(s.title)}</span>
                <span class="situation-count">${s.steps.length} langkah</span>
              </summary>
              <ol class="situation-steps">${s.steps.map((step, i) => `
                <li><span class="situation-step-num">${i + 1}</span><span>${esc(step)}</span></li>`).join('')}</ol>
            </details>`).join('')}
        </div>
      </section>

      <p class="footnote offline-note">${offlineReady
        ? '✓ App ini sudah tersimpan dan bisa dibuka tanpa internet.'
        : 'Buka app ini sekali saat online supaya tersimpan untuk dipakai tanpa internet.'}</p>
    `;
  }

  function formatRoutesFareSummary(routes) {
    const jpy = routes.filter((r) => r.currency === 'JPY').reduce((s, r) => s + r.fare, 0);
    const twd = routes.filter((r) => r.currency === 'TWD').reduce((s, r) => s + r.fare, 0);
    const parts = [];
    if (jpy > 0) parts.push(fmtCurrency(jpy, 'JPY'));
    if (twd > 0) parts.push(fmtCurrency(twd, 'TWD'));
    return parts.join(' + ');
  }

  // Views
  function renderItinerary() {
    const day = trip.days.find(({ id }) => id === state.activeDay) || trip.days[0];
    const meta = DAY_META[day.id] || { tag: '', summary: '' };
    const dayRoutes = routesForDay(day);
    const fareText = formatRoutesFareSummary(dayRoutes);
    const allOpen = !state.itineraryCompact;
    state.autoOpened = '';

    return `
      <div class="day-strip-wrap">
        <div class="day-strip" role="tablist" aria-label="Pilih tanggal perjalanan">
          ${trip.days.map((d) => {
            const active = d.id === day.id;
            const dMeta = DAY_META[d.id];
            return `<button type="button" role="tab" class="day-pill${active ? ' is-active' : ''}" data-day="${esc(d.id)}" aria-selected="${active}">
              <span class="day-pill-top">${esc(shortWeekday(d.weekday))} · ${esc(d.label)}</span>
              <strong class="day-pill-tag">${esc(dMeta?.tag || d.label)}</strong>
            </button>`;
          }).join('')}
        </div>
      </div>

      <section class="day-banner" aria-label="Ringkasan hari">
        <div class="day-banner-top">
          <div>
            <span class="day-kicker">${esc(day.weekday)}, ${esc(day.label)} 2026</span>
            <h2 class="day-headline">${esc(meta.summary || `${day.weekday}, ${day.label}`)}</h2>
          </div>
          <button type="button" class="toggle-all-btn" data-toggle-all="itinerary" aria-pressed="${allOpen}">
            ${allOpen ? 'Ringkas semua' : 'Buka semua'}
          </button>
        </div>
        <div class="day-stats">
          <span class="day-stat-chip">📍 <strong>${day.events.length}</strong> agenda</span>
          ${dayRoutes.length
            ? `<span class="day-stat-chip is-transit">🚆 <strong>${dayRoutes.length}</strong> rute · <strong>${esc(fareText)}</strong></span>`
            : `<span class="day-stat-chip">🚶 Rute fleksibel / lihat guide</span>`}
        </div>
      </section>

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
    const summaryEl = document.querySelector('#routes-toolbar-meta');
    if (!container) return;
    const list = filteredRoutes();
    const fareSum = formatRoutesFareSummary(list);
    if (summaryEl) {
      summaryEl.innerHTML = list.length
        ? `Menampilkan <strong>${list.length} rute</strong>${fareSum ? ` · Estimasi <strong>${esc(fareSum)}</strong>/org` : ''}`
        : '0 rute ditemukan';
    }
    if (!list.length) {
      container.innerHTML = `<div class="empty-state">Tidak ada rute yang cocok. Coba kata kunci lain.</div>`;
      return;
    }
    const groups = new Map();
    list.forEach((route) => {
      const groupName = route.date.split(' · ')[0];
      if (!groups.has(groupName)) groups.set(groupName, []);
      groups.get(groupName).push(route);
    });

    container.innerHTML = [...groups.entries()]
      .map(([groupName, routes]) => {
        const dayObj = trip.days.find((d) => groupName.includes(d.routeDay));
        const dayMeta = dayObj ? DAY_META[dayObj.id] : null;
        const groupFare = formatRoutesFareSummary(routes);
        return `
          <section class="route-day-group">
            <div class="route-group-header">
              <div>
                <h3 class="route-group-title">${esc(groupName)}</h3>
                ${dayMeta?.summary ? `<span class="route-group-sub">${esc(dayMeta.summary)}</span>` : ''}
              </div>
              <span class="route-group-fare">${routes.length} rute · <strong>${esc(groupFare)}</strong></span>
            </div>
            <div class="stack">${routes.map((r) => renderRouteCard(r, true)).join('')}</div>
          </section>
        `;
      })
      .join('');
  }

  function renderRoutes() {
    const daysWithRoutes = trip.days.filter((day) => routesForDay(day).length > 0);
    const allOpen = !state.routesCompact;
    return `
      <div class="controls-bar">
        <div class="search-box">
          <label class="visually-hidden" for="route-search">Cari stasiun atau rute</label>
          <input class="search-input" id="route-search" type="search" autocomplete="off" placeholder="Cari stasiun, kuil, bus, atau kode (misal M22, NK03, Nara)..." value="${esc(state.routeQuery)}">
        </div>
        <div class="day-strip" role="group" aria-label="Filter rute">
          <button type="button" class="day-pill${state.routeFilter === 'all' ? ' is-active' : ''}" data-route-filter="all">
            <span class="day-pill-top">Semua</span>
            <strong class="day-pill-tag">${trip.routes.length} rute</strong>
          </button>
          ${daysWithRoutes.map((d) => {
            const dMeta = DAY_META[d.id];
            return `<button type="button" class="day-pill${state.routeFilter === d.id ? ' is-active' : ''}" data-route-filter="${esc(d.id)}">
              <span class="day-pill-top">${esc(shortWeekday(d.weekday))} · ${esc(d.label)}</span>
              <strong class="day-pill-tag">${esc(dMeta?.tag || d.label)}</strong>
            </button>`;
          }).join('')}
          <button type="button" class="day-pill${state.routeFilter === 'taiwan' ? ' is-active' : ''}" data-route-filter="taiwan">
            <span class="day-pill-top">11 Des</span>
            <strong class="day-pill-tag">Taiwan MRT</strong>
          </button>
        </div>
        <div class="routes-toolbar">
          <span class="routes-toolbar-meta" id="routes-toolbar-meta"></span>
          <button type="button" class="toggle-all-btn" data-toggle-all="routes" aria-pressed="${allOpen}">
            ${allOpen ? 'Ringkas semua' : 'Buka semua'}
          </button>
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

    main.innerHTML = views[state.view]()
      + (trip.updated ? `<p class="footnote version-note">Versi data: ${esc(trip.updated)}</p>` : '');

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
      const targetScope = toggleAll.dataset.toggleAll;
      const open = toggleAll.getAttribute('aria-pressed') !== 'true';
      if (targetScope === 'routes') {
        state.routesCompact = !open;
        document.querySelectorAll('#routes-results details.fold').forEach((d) => {
          d.open = open;
        });
      } else {
        state.itineraryCompact = !open;
        document.querySelectorAll('.timeline details.fold').forEach((d) => {
          d.open = open;
        });
      }
      toggleAll.setAttribute('aria-pressed', String(open));
      toggleAll.textContent = open ? 'Ringkas semua' : 'Buka semua';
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

    const copyBtn = event.target.closest('[data-copy-text]');
    if (copyBtn) {
      copyText(copyBtn.dataset.copyText);
      return;
    }

    const sosJumpBtn = event.target.closest('[data-sos-jump]');
    if (sosJumpBtn) {
      const target = document.getElementById(sosJumpBtn.dataset.sosJump);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    const sosContactFilterBtn = event.target.closest('[data-sos-contact-filter]');
    if (sosContactFilterBtn) {
      state.sosContactFilter = sosContactFilterBtn.dataset.sosContactFilter;
      document.querySelectorAll('[data-sos-contact-filter]').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.sosContactFilter === state.sosContactFilter);
      });
      const listEl = document.getElementById('sos-contacts-list');
      if (listEl) listEl.innerHTML = renderSosContactsList();
      return;
    }

    const sosPhraseFilterBtn = event.target.closest('[data-sos-phrase-filter]');
    if (sosPhraseFilterBtn) {
      state.sosPhraseFilter = sosPhraseFilterBtn.dataset.sosPhraseFilter;
      document.querySelectorAll('[data-sos-phrase-filter]').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.sosPhraseFilter === state.sosPhraseFilter);
      });
      const listEl = document.getElementById('sos-phrases-list');
      if (listEl) listEl.innerHTML = renderSosPhrasesList();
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

  // Mode offline + pemberitahuan kalau ada versi baru yang sudah terunduh
  let updateTimer;
  function showUpdateBar() {
    clearTimeout(updateTimer);
    updateTimer = setTimeout(() => {
      if (document.querySelector('.update-bar')) return;
      const bar = document.createElement('button');
      bar.type = 'button';
      bar.className = 'update-bar';
      bar.textContent = 'Versi baru tersedia · ketuk untuk muat ulang';
      bar.addEventListener('click', () => location.reload());
      document.body.append(bar);
    }, 1500);
  }

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data?.type === 'app-updated') showUpdateBar();
    });
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController) showUpdateBar();
    });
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
