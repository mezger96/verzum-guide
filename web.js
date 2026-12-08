/* Verzum-Guide Web-Version: ersetzt den Claude-Artifact-Speicher (window.claude.use('db'|'user'))
   durch Supabase mit Discord-Login. Jeder schreibt nur sein eigenes Profil, angemeldete Nutzer
   lesen alle Profile (Freunde-Seite). Ohne Anmeldung speichert der Guide nur im Browser. */
(function () {
  'use strict';
  var C = window.VZ_CONFIG || {};
  var configured = !!(C.url && C.anonKey && !/DEIN|XXXX/.test(C.url + C.anonKey) && window.supabase);
  var sb = configured ? window.supabase.createClient(C.url, C.anonKey, {
    auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  }) : null;

  var urlErr = null;
  try {
    var q = new URLSearchParams(location.search);
    urlErr = q.get('error_description') || q.get('error');
  } catch (e) {}

  var sessionP = (sb ? sb.auth.getSession().then(function (r) { return r.data.session; }).catch(function () { return null; }) : Promise.resolve(null))
    .then(function (s) {
      if (location.search) { try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {} }
      return s;
    });

  /* ---------- Speicher-Adapter (gleiche Form wie der Artifact-Speicher) ---------- */
  function snap(d) { return { exists: !!d, data: function () { return d; } }; }
  function mkDb(uid) {
    return {
      doc: function (path) {
        var p = String(path).split('/'), col = p[0], id = p[1];
        return {
          get: function () {
            /* Startpreise für neue Nutzer (Kevin 08.12.): einmalig Kevins Preise, danach eigene */
            if (col === 'shared' && id === 'prices') return fetch('startpreise.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).then(snap).catch(function () { return snap(null); });
            if (col !== 'profiles') return Promise.resolve(snap(null));
            return sb.from('profiles').select('data').eq('id', id).maybeSingle().then(function (r) {
              if (r.error) throw r.error;
              return snap(r.data ? r.data.data : null);
            });
          },
          set: function (obj) {
            if (col !== 'profiles' || id !== uid) return Promise.reject(new Error('Nur das eigene Profil ist speicherbar'));
            return sb.from('profiles').upsert({ id: id, data: obj, updated_at: new Date().toISOString() }).then(function (r) {
              if (r.error) throw r.error;
            });
          }
        };
      },
      collection: function (col) {
        return {
          onSnapshot: function (cb, err) {
            if (col !== 'profiles') { cb({ docs: [] }); return function () {}; }
            var t = null, stop = false;
            function load() {
              sb.from('profiles').select('id,data').then(function (r) {
                if (stop) return;
                if (r.error) { if (err) err(r.error); return; }
                cb({ docs: (r.data || []).map(function (x) { return { id: x.id, data: function () { return x.data || {}; } }; }) });
              });
            }
            function soon() { clearTimeout(t); t = setTimeout(load, 1500); }
            load();
            var ch = null;
            try {
              ch = sb.channel('vz-profiles').on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, soon).subscribe();
            } catch (e) {}
            var iv = setInterval(load, 120000);
            return function () { stop = true; clearInterval(iv); clearTimeout(t); if (ch) sb.removeChannel(ch); };
          }
        };
      }
    };
  }

  window.claude = {
    use: function (what) {
      return sessionP.then(function (s) {
        if (!s) return null;
        if (what === 'db') return mkDb(s.user.id);
        if (what === 'user') return { id: function () { return Promise.resolve(s.user.id); } };
        return null;
      });
    }
  };

  /* ---------- Sicherung (Datei) ---------- */
  function LS(k) { try { return JSON.parse(localStorage.getItem('vz_' + k)); } catch (e) { return null; } }
  function LSset(k, v) { try { localStorage.setItem('vz_' + k, JSON.stringify(v)); } catch (e) {} }

  function currentProfile() {
    return sessionP.then(function (s) {
      if (!s) return null;
      return sb.from('profiles').select('data').eq('id', s.user.id).maybeSingle().then(function (r) { return r.data ? r.data.data : null; });
    }).catch(function () { return null; }).then(function (d) {
      if (d) return d;
      var p = LS('profile') || {};
      var o = JSON.parse(JSON.stringify(p));
      o.pr = LS('prices') || {};
      return o;
    });
  }

  function download() {
    currentProfile().then(function (p) {
      var data = { vzBackup: 1, from: 'web', date: new Date().toISOString().slice(0, 10), profile: p };
      var blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'verzum_sicherung_' + data.date + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    });
  }

  function importFile(file) {
    var fr = new FileReader();
    fr.onload = function () {
      var o;
      try { o = JSON.parse(fr.result); } catch (e) { msg('Die Datei ist keine gültige Sicherung.'); return; }
      var p = o && o.profile ? o.profile : o;
      if (p && !Array.isArray(p.slots) && p.pr && typeof p.pr === 'object') {
        if (confirm('Nur die Marktpreise aus der Datei übernehmen? Dein Stand bleibt.')) applyPrices(p.pr);
        return;
      }
      if (!p || !Array.isArray(p.slots)) { msg('In der Datei steht kein Guide-Stand.'); return; }
      if (!confirm('Deinen aktuellen Stand durch die Sicherung' + (p.name ? ' von „' + p.name + '“' : '') + ' ersetzen?')) return;
      var pr = p.pr && typeof p.pr === 'object' ? p.pr : null;
      /* Preise nicht stillschweigend überschreiben (Kevin 08.12.): extra fragen */
      var takePr = pr && confirm('Auch die Marktpreise aus der Sicherung übernehmen?\n\nOK = Preise aus der Datei\nAbbrechen = deine jetzigen Preise behalten');
      var prof = JSON.parse(JSON.stringify(p)); delete prof.pr; delete prof.at;
      LSset('profile', prof);
      var opt = LS('opt') || {}; if (prof.cls) opt.cls = prof.cls; LSset('opt', opt);
      sessionP.then(function (s) {
        var curP = Promise.resolve(LS('prices') || {});
        if (s) curP = sb.from('profiles').select('data').eq('id', s.user.id).maybeSingle().then(function (r) {
          var od = r.data && r.data.data; return (od && od.pr) || LS('prices') || {};
        });
        return curP.then(function (cur) {
          var np = takePr ? Object.assign({}, cur, pr) : Object.assign({}, pr || {}, cur);
          LSset('prices', np);
          if (!s) return;
          var d = JSON.parse(JSON.stringify(p)); d.pr = np; d.at = Date.now();
          return sb.from('profiles').upsert({ id: s.user.id, data: d, updated_at: new Date().toISOString() });
        });
      }).then(function (r) {
        if (r && r.error) { msg('Online speichern hat nicht geklappt: ' + r.error.message); return; }
        location.reload();
      });
    };
    fr.readAsText(file);
  }

  /* Nur Marktpreise übernehmen (z. B. Kevins Startpreise), Stand bleibt */
  function applyPrices(pr) {
    sessionP.then(function (s) {
      if (!s) { LSset('prices', Object.assign(LS('prices') || {}, pr)); return null; }
      return sb.from('profiles').select('data').eq('id', s.user.id).maybeSingle().then(function (r) {
        var d = (r.data && r.data.data) || JSON.parse(JSON.stringify(LS('profile') || { name: '', cls: 'warrior', slots: [] }));
        d.pr = Object.assign({}, d.pr || LS('prices') || {}, pr); d.at = Date.now();
        LSset('prices', d.pr);
        return sb.from('profiles').upsert({ id: s.user.id, data: d, updated_at: new Date().toISOString() });
      });
    }).then(function (r) {
      if (r && r.error) { msg('Online speichern hat nicht geklappt: ' + r.error.message); return; }
      location.reload();
    });
  }
  function startPrices() {
    fetch('startpreise.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.p) return;
      if (confirm('Deine Marktpreise durch die Startpreise' + (j.von ? ' von ' + j.von : '') + (j.stand ? ' (Stand ' + j.stand + ')' : '') + ' ersetzen?\nDein Stand (Ausrüstung usw.) bleibt unverändert.')) applyPrices(j.p);
    }).catch(function () { msg('Startpreise konnten nicht geladen werden.'); });
  }

  /* ---------- Anmelde-Kasten in der Seitenleiste ---------- */
  var box = null;
  function msg(t) { var m = box && box.querySelector('.vzmsg'); if (m) m.textContent = t; }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function draw(s) {
    var meta = s && s.user && s.user.user_metadata || {};
    var who = meta.full_name || meta.name || meta.user_name || 'Discord';
    var h = '';
    if (!sb) h += '<p class="vzinfo">Online-Speicher ist noch nicht eingerichtet. Dein Stand bleibt in diesem Browser.</p>';
    else if (!s) h += '<button type="button" class="vzlogin">Mit Discord anmelden</button><p class="vzinfo">Ohne Anmeldung speichert der Guide nur in diesem Browser.</p>';
    else h += '<p class="vzinfo">Angemeldet als <b>' + esc(who) + '</b></p><button type="button" class="vzlogout">Abmelden</button>';
    h += '<p class="vzbak"><a href="#" class="vzdl">Sicherung speichern</a> · <a href="#" class="vzul">Sicherung laden</a></p><p class="vzbak"><a href="#" class="vzsp">Startpreise übernehmen</a></p><input type="file" accept=".json,application/json" hidden><p class="vzmsg" role="status"></p>';
    box.innerHTML = h;
    var b;
    if ((b = box.querySelector('.vzlogin'))) b.onclick = function () { login(b); };
    if ((b = box.querySelector('.vzlogout'))) b.onclick = function () { sb.auth.signOut().then(function () { location.reload(); }); };
    var inp = box.querySelector('input[type=file]');
    box.querySelector('.vzdl').onclick = function (e) { e.preventDefault(); download(); };
    box.querySelector('.vzul').onclick = function (e) { e.preventDefault(); inp.click(); };
    box.querySelector('.vzsp').onclick = function (e) { e.preventDefault(); startPrices(); };
    inp.onchange = function () { if (inp.files[0]) importFile(inp.files[0]); inp.value = ''; };
    if (urlErr) msg('Anmeldung fehlgeschlagen: ' + urlErr);
  }

  function mount() {
    var st = document.getElementById('status');
    if (!st || box) return;
    var css = document.createElement('style');
    css.textContent = '#vzacc{padding:0 0 12px;font-size:14px;color:#c9b894}#vzacc p{margin:4px 0}#vzacc button{width:100%;min-height:36px;padding:6px 10px;background:#5865f2;color:#fff;border:0;border-radius:8px;font-weight:700;cursor:pointer}#vzacc .vzlogout{background:transparent;color:inherit;border:1px solid currentColor;font-weight:600}#vzacc a{color:inherit}#vzacc .vzmsg:empty{display:none}#vzacc .vzmsg{color:#ef6a45}.vzgate{margin-top:10px;font-size:14px}.vzgate p{margin:6px 0}.vzgate button{min-height:32px;padding:4px 12px;background:#5865f2;color:#fff;border:0;border-radius:8px;font-weight:700;cursor:pointer;margin-left:6px}.vzgate a{color:inherit}';
    document.head.appendChild(css);
    box = document.createElement('div');
    box.id = 'vzacc';
    st.parentNode.insertBefore(box, st.nextSibling);
    sessionP.then(function (s) { draw(s); if (sb && !s) lock(); else watchGate(s); });
  }

  /* Start-Dialog (Klassenwahl): Anmeldung/Sicherung auch dort anbieten, damit bestehende Spieler
     ihren Stand laden können, statt neu anzufangen. */
  function login(btn) {
    if (btn) btn.disabled = true;
    sb.auth.signInWithOAuth({ provider: 'discord', options: { redirectTo: location.origin + location.pathname, scopes: 'identify' } })
      .then(function (r) { if (r.error) { if (btn) btn.disabled = false; msg(r.error.message); } });
  }
  /* Login-Pflicht (Kevin 08.12.): ohne Discord-Anmeldung nur der Anmeldebildschirm */
  function lock() {
    var css = document.createElement('style');
    css.textContent = 'body.vzlocked #app,body.vzlocked #cgate,body.vzlocked #kfab,body.vzlocked #bgart~#navbg{display:none!important}body.vzlocked{overflow:hidden}' +
      '#vzlock{position:fixed;inset:0;z-index:99999;display:grid;place-items:center;padding:20px;background:radial-gradient(ellipse at top,#3a2a16,#15110c 70%);color:#efe5d2;font:16px/1.5 "Source Sans 3",system-ui,sans-serif}' +
      '#vzlock .vzlbox{max-width:420px;width:100%;text-align:center;background:#1f1912;border:2px solid #e0ad4a;border-radius:14px;padding:32px 26px;box-shadow:0 10px 40px #000a}' +
      '#vzlock h1{font-family:Cinzel,Georgia,serif;color:#e0ad4a;font-size:28px;margin:6px 0 4px}#vzlock .vzls{letter-spacing:.2em;font-size:12px;color:#b3a283;text-transform:uppercase}' +
      '#vzlock p{color:#c9b894;margin:16px 0}#vzlock button{width:100%;min-height:48px;font:inherit;font-weight:700;font-size:17px;background:#5865f2;color:#fff;border:0;border-radius:10px;cursor:pointer}' +
      '#vzlock button:disabled{opacity:.6}#vzlock .vzlerr{color:#ef6a45;font-size:14px}#vzlock .vzlsm{font-size:13px;color:#8f8068;margin-bottom:0}';
    document.head.appendChild(css);
    document.body.classList.add('vzlocked');
    var d = document.createElement('div');
    d.id = 'vzlock';
    d.innerHTML = '<div class="vzlbox" role="dialog" aria-modal="true" aria-labelledby="vzlt"><div style="font-size:34px">⚔</div><h1 id="vzlt">Verzum</h1><div class="vzls">Upgrade-Guide</div>' +
      '<p>Melde dich mit deinem Discord-Konto an. Dein Stand und deine Marktpreise werden dann für dich gespeichert, und du siehst den Fortschritt deiner Freunde.</p>' +
      '<button type="button">Mit Discord anmelden</button>' +
      (urlErr ? '<p class="vzlerr">Anmeldung fehlgeschlagen: ' + esc(urlErr) + '</p>' : '') +
      '<p class="vzlsm">Der Guide sieht nur dein Discord-Profil, keine Nachrichten und keine Server.</p></div>';
    document.body.appendChild(d);
    var b = d.querySelector('button');
    b.onclick = function () { login(b); };
    b.focus();
  }
  function watchGate(s) {
    function add() {
      var f = document.querySelector('#cgate .cgf');
      if (!f || f.querySelector('.vzgate')) return;
      var d = document.createElement('div');
      d.className = 'vzgate';
      d.innerHTML = (sb && !s
        ? '<p>Schon einen Stand gespeichert? <button type="button" class="vzgl">Mit Discord anmelden</button></p>'
        : '') + '<p><a href="#" class="vzgu">Sicherungsdatei laden</a></p>';
      f.appendChild(d);
      var b = d.querySelector('.vzgl'); if (b) b.onclick = function () { login(b); };
      d.querySelector('.vzgu').onclick = function (e) { e.preventDefault(); var i = box && box.querySelector('input[type=file]'); if (i) i.click(); };
    }
    add();
    new MutationObserver(add).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
