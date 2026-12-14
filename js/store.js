/* ------------------------------------------------------------------
   store.js — where posted decks live.

   One interface, two backends:
     Store.list()          -> Promise<Record[]>
     Store.add(data)       -> Promise<Record>
     Store.mode            -> 'local' | 'supabase'

   'local' uses localStorage: instant, no setup, but browser-scoped.
   'supabase' uses a hosted Postgres table over plain fetch: shared.
   ------------------------------------------------------------------ */

window.Store = (() => {
  'use strict';

  const CFG = Object.assign(
    { mode: 'local', supabaseUrl: '', supabaseKey: '', table: 'skate_designs' },
    window.SKATE_CONFIG || {}
  );

  const LS_KEY = 'skateArchive.v1';
  const MAX_REMOTE_ROWS = 300;

  const uid = () => {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  };

  const clean = (value, max) => String(value || '').trim().slice(0, max);

  function makeRecord(data) {
    return {
      id: uid(),
      created: new Date().toISOString(),
      title: clean(data.title, 60) || 'Untitled deck',
      author: clean(data.author, 40) || 'Anonymous',
      front: data.front || null,
      back: data.back || null,
      bg: data.bg || '#ffffff'
    };
  }

  /* ---------------- local backend ---------------- */

  function readLocal() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      return [];
    }
  }

  // Writes the list, shedding the oldest posts if the quota is hit,
  // so one big design never blocks the next post entirely.
  function writeLocal(items) {
    let list = items.slice();
    for (let attempt = 0; attempt < 15; attempt++) {
      try {
        localStorage.setItem(LS_KEY, JSON.stringify(list));
        return;
      } catch (err) {
        if (list.length <= 1) {
          throw new Error('This browser refused to store the design (storage full or blocked).');
        }
        list = list.slice(0, list.length - 1);
      }
    }
    throw new Error('Browser storage is full.');
  }

  /* ---------------- supabase backend ---------------- */

  const remoteBase = () =>
    String(CFG.supabaseUrl).replace(/\/+$/, '') + '/rest/v1/' + encodeURIComponent(CFG.table);

  const remoteHeaders = (extra) =>
    Object.assign(
      {
        apikey: CFG.supabaseKey,
        Authorization: 'Bearer ' + CFG.supabaseKey
      },
      extra || {}
    );

  const readFailure = (response, label) =>
    response.text().then((body) => {
      throw new Error(label + ' failed (' + response.status + '). ' + body.slice(0, 300));
    });

  async function remoteList() {
    const response = await fetch(
      remoteBase() + '?select=*&order=created.desc&limit=' + MAX_REMOTE_ROWS,
      { headers: remoteHeaders() }
    );
    if (!response.ok) await readFailure(response, 'Gallery load');
    const rows = await response.json();
    return Array.isArray(rows) ? rows : [];
  }

  async function remoteAdd(record) {
    const response = await fetch(remoteBase(), {
      method: 'POST',
      headers: remoteHeaders({
        'Content-Type': 'application/json',
        Prefer: 'return=representation'
      }),
      body: JSON.stringify(record)
    });
    if (!response.ok) await readFailure(response, 'Posting');
    const rows = await response.json();
    return Array.isArray(rows) && rows[0] ? rows[0] : record;
  }

  /* ---------------- public API ---------------- */

  let mode = CFG.mode === 'supabase' ? 'supabase' : 'local';

  if (mode === 'supabase' && (!CFG.supabaseUrl || !CFG.supabaseKey)) {
    console.warn(
      '[skate] mode is "supabase" but supabaseUrl / supabaseKey are empty in js/config.js — using local storage instead.'
    );
    mode = 'local';
  }

  return {
    mode,

    list() {
      if (mode === 'supabase') return remoteList();
      return Promise.resolve(readLocal());
    },

    add(data) {
      const record = makeRecord(data);
      if (mode === 'supabase') return remoteAdd(record);
      return new Promise((resolve) => {
        const items = readLocal();
        items.unshift(record);
        writeLocal(items);
        resolve(record);
      });
    }
  };
})();
