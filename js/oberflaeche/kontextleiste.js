// kontextleiste.js – Leiste zum aktiven Werkzeug neben der Werkzeugleiste: Farbe (Palette + eigene Farbe),
// Stärke (fein/mittel/dick + Regler), Strichart und die eigenen Optionen des Werkzeugs (wahl, regler, schalter,
// knopf; siehe docs/ARCHITEKTUR.md). Ohne Optionen blendet sie sich aus.
// Werkzeuge dürfen statt der Standardwerte angeben: staerken { fein, mittel, dick }, staerkeMin, staerkeMax,
// staerkeSchritt; eigene Regler zusätzlich einheit (z. B. 'mm'); eigene Knöpfe symbol und aus (true oder
// Funktion (k) → true = deaktiviert, nachgeführt bei 'stil', 'auswahl', 'objekte').
import { werkzeug } from '../werkzeuge/register.js';
import { STIFT_FARBEN, STAERKEN, farbe, tafel } from '../ansicht/stile.js';
import { mitEinheit } from '../kern/zahlformat.js';
import { stapel, abschirmen, knopf, setzeText, mitHinweisen } from './leiste.js';
import { symbol } from './symbole.js';

const MARKER_STAERKEN = { fein: 3, mittel: 5, dick: 9 };
const STUFEN_BREITE = [1.4, 3.2, 6];                  // Strichbreite der Vorschau im Knopf (px im 24er-Raster)
const ARTEN = {                                        // Vorschau der Stricharten
  voll: '',
  strich: '5 3.5',
  punkt: '0.01 4.2',
  strichpunkt: '7 3.2 0.01 3.2',
};

function linie(breite, muster = '') {
  return '<svg class="symbol" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
    `<line x1="3.5" y1="12" x2="20.5" y2="12" stroke="currentColor" stroke-width="${breite}" stroke-linecap="round"` +
    (muster ? ` stroke-dasharray="${muster}"` : '') + '/></svg>';
}

function stellen(schritt) {
  if (!schritt || schritt >= 1) return 0;
  return schritt >= 0.1 ? 1 : 2;
}

export function einrichten(k) {
  const el = document.createElement('div');
  el.className = 'gt-kontextleiste';
  el.setAttribute('role', 'toolbar');
  el.hidden = true;
  abschirmen(el);
  const { huelle, pruefe } = mitHinweisen(el);
  huelle.classList.add('gt-kl-huelle');
  huelle.hidden = true;
  stapel(k).appendChild(huelle);

  let aktualisierer = [];
  let ziehtRegler = false;

  function abschnitt(text) {
    const a = document.createElement('div');
    a.className = 'gt-kl-abschnitt';
    a.setAttribute('role', 'group');
    a.setAttribute('aria-label', text);
    el.appendChild(a);
    return a;
  }

  function regler({ schluessel, text, min, max, schritt, lies, setze, anzeige }) {
    const r = document.createElement('label');
    r.className = 'gt-regler';
    const ein = document.createElement('input');
    ein.type = 'range';
    ein.min = String(min);
    ein.max = String(max);
    ein.step = String(schritt);
    ein.dataset.schluessel = schluessel;
    ein.setAttribute('aria-label', text);
    const wert = document.createElement('span');
    wert.className = 'gt-regler-wert';
    r.append(ein, wert);
    ein.addEventListener('pointerdown', () => { ziehtRegler = true; });
    ein.addEventListener('input', () => setze(parseFloat(ein.value)));
    ein.addEventListener('change', () => { ziehtRegler = false; });
    aktualisierer.push(() => {
      const v = lies();
      if (typeof v === 'number' && Number.isFinite(v)) {
        if (document.activeElement !== ein || !ziehtRegler) ein.value = String(v);
        wert.textContent = anzeige(v);
        ein.setAttribute('aria-valuetext', anzeige(v));
      }
    });
    return r;
  }

  function farben(def, id) {
    const a = abschnitt(k.t('ui.farbe'));
    const seite = k.seite();
    const tafelName = (seite && seite.tafel) || 'weiss';
    const palette = k.einstellungen.palette;
    el.style.setProperty('--tafelgrund', tafel(tafelName).grund);
    for (const name of def.farben || STIFT_FARBEN) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'gt-farbe';
      b.dataset.schluessel = 'farbe.' + name;
      b.innerHTML = `<span class="gt-farbfleck" style="background:${farbe(name, tafelName, palette)}"></span>`;
      setzeText(b, '', k.t('farbe.' + name));
      b.addEventListener('click', () => k.setzeStil(id, { farbe: name }));
      a.appendChild(b);
      aktualisierer.push(() => b.setAttribute('aria-pressed', k.stil(id, def.stil).farbe === name ? 'true' : 'false'));
    }
    // eigene Farbe: das Farbfeld des Systems liegt unsichtbar über dem Knopf
    const eigen = document.createElement('label');
    eigen.className = 'gt-farbe gt-eigen';
    eigen.title = k.t('ui.eigeneFarbe');
    eigen.innerHTML = symbol('palette') + '<span class="gt-farbfleck"></span>';
    const ein = document.createElement('input');
    ein.type = 'color';
    ein.dataset.schluessel = 'farbe.eigen';
    ein.setAttribute('aria-label', k.t('ui.eigeneFarbe'));
    ein.addEventListener('input', () => k.setzeStil(id, { farbe: ein.value.toUpperCase() }));
    eigen.appendChild(ein);
    a.appendChild(eigen);
    aktualisierer.push(() => {
      const f = k.stil(id, def.stil).farbe || '';
      const istEigen = f[0] === '#';
      eigen.classList.toggle('gt-an', istEigen);
      eigen.querySelector('.gt-farbfleck').style.background = istEigen ? f : 'transparent';
      if (istEigen && /^#[0-9a-f]{6}$/i.test(f) && ein.value.toUpperCase() !== f.toUpperCase()) ein.value = f.toLowerCase();
    });
  }

  function staerken(def, id) {
    const a = abschnitt(k.t('ui.staerke'));
    const stufen = def.staerken || (def.marker ? MARKER_STAERKEN : STAERKEN);
    const stellenZahl = def.marker ? 1 : 2;
    const mm = (v) => mitEinheit(v, stellenZahl, 'mm', { kuerzen: true });
    Object.entries(stufen).forEach(([stufe, wert], i) => {
      const name = k.t('staerke.' + stufe);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'gt-staerke';
      b.dataset.schluessel = 'staerke.' + stufe;
      b.innerHTML = linie(STUFEN_BREITE[Math.min(i, 2)]) + '<span class="gt-text"></span>';
      setzeText(b, name, `${name} (${mm(wert)})`);
      b.addEventListener('click', () => k.setzeStil(id, { staerke: wert }));
      a.appendChild(b);
      aktualisierer.push(() => {
        const s = k.stil(id, def.stil).staerke;
        b.setAttribute('aria-pressed', Math.abs(s - wert) < 1e-6 ? 'true' : 'false');
      });
    });
    a.appendChild(regler({
      schluessel: 'staerke.regler',
      text: k.t('staerke.regler'),
      min: def.staerkeMin ?? (def.marker ? 2 : 0.2),
      max: def.staerkeMax ?? (def.marker ? 14 : 4),
      schritt: def.staerkeSchritt ?? (def.marker ? 0.5 : 0.05),
      lies: () => k.stil(id, def.stil).staerke,
      setze: (v) => k.setzeStil(id, { staerke: v }),
      anzeige: mm,
    }));
  }

  function arten(def, id) {
    const a = abschnitt(k.t('ui.art'));
    for (const [art, muster] of Object.entries(ARTEN)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'gt-art';
      b.dataset.schluessel = 'art.' + art;
      b.innerHTML = linie(2.4, muster);
      setzeText(b, '', k.t('art.' + art));
      b.addEventListener('click', () => k.setzeStil(id, { art }));
      a.appendChild(b);
      aktualisierer.push(() => b.setAttribute('aria-pressed', (k.stil(id, def.stil).art || 'voll') === art ? 'true' : 'false'));
    }
  }

  function eigene(o) {
    const text = k.t(o.text);
    const sk = 'eigen.' + o.id;
    if (o.art === 'wahl') {
      const a = abschnitt(text);
      a.classList.add('gt-kl-wahl');
      const kopf = document.createElement('span');
      kopf.className = 'gt-kl-name';
      kopf.textContent = text;
      a.appendChild(kopf);
      for (const w of o.werte || []) {
        const wt = k.t(w.text);
        const b = knopf({ klasse: 'gt-kl-knopf' + (w.symbol ? '' : ' gt-ohne-symbol') + (o.kompakt && w.symbol ? ' gt-kl-kompakt' : ''), sym: w.symbol || '', text: wt, label: `${text}: ${wt}` });
        b.dataset.schluessel = sk + '.' + w.wert;
        b.addEventListener('click', () => { o.setze(k, w.wert); aktualisiere(); });
        a.appendChild(b);
        aktualisierer.push(() => b.setAttribute('aria-pressed', o.lies(k) === w.wert ? 'true' : 'false'));
      }
    } else if (o.art === 'regler') {
      const a = abschnitt(text);
      const kopf = document.createElement('span');
      kopf.className = 'gt-kl-name';
      kopf.textContent = text;
      a.appendChild(kopf);
      const st = stellen(o.schritt);
      a.appendChild(regler({
        schluessel: sk, text,
        min: o.min ?? 0, max: o.max ?? 1, schritt: o.schritt ?? 0.01,
        lies: () => o.lies(k),
        setze: (v) => o.setze(k, v),
        anzeige: (v) => mitEinheit(v, st, o.einheit || '', { kuerzen: true }),
      }));
    } else if (o.art === 'schalter') {
      const a = abschnitt(text);
      const b = knopf({ klasse: 'gt-kl-knopf gt-schalter', sym: 'haken', text });
      b.dataset.schluessel = sk;
      b.addEventListener('click', () => { o.setze(k, !o.lies(k)); aktualisiere(); });
      a.appendChild(b);
      aktualisierer.push(() => b.setAttribute('aria-pressed', o.lies(k) ? 'true' : 'false'));
    } else if (o.art === 'knopf') {
      const a = abschnitt(text);
      const b = knopf({ klasse: 'gt-kl-knopf' + (o.symbol ? '' : ' gt-ohne-symbol'), sym: o.symbol || '', text });
      b.dataset.schluessel = sk;
      b.addEventListener('click', () => { o.setze(k); aktualisiere(); });
      a.appendChild(b);
      if (o.aus !== undefined) {
        aktualisierer.push(() => { b.disabled = !!(typeof o.aus === 'function' ? o.aus(k) : o.aus); });
      }
    }
  }

  function aktualisiere() {
    for (const fn of aktualisierer) {
      try { fn(); } catch (e) { console.error(e); }
    }
  }

  function bauen() {
    const fokus = el.contains(document.activeElement) ? document.activeElement.dataset.schluessel : null;
    aktualisierer = [];
    el.textContent = '';
    const id = k.zustand.werkzeug;
    const def = werkzeug(id);
    const opt = (def && def.optionen) || [];
    let eig = [];
    if (def && typeof def.eigeneOptionen === 'function') {
      try { eig = def.eigeneOptionen(k) || []; } catch (e) { console.error(e); }
    }
    if (!def || (!opt.length && !eig.length)) { el.hidden = true; huelle.hidden = true; return; }
    el.hidden = false;
    huelle.hidden = false;
    pruefe();

    const n = k.t('werkzeug.' + id);
    const name = n === 'werkzeug.' + id ? id : n;
    el.setAttribute('aria-label', k.t('ui.kontextleiste', name));
    const titel = document.createElement('div');
    titel.className = 'gt-kl-titel';
    titel.innerHTML = symbol(def.symbol || id) + '<span class="gt-text"></span>';
    titel.querySelector('.gt-text').textContent = name;
    el.appendChild(titel);

    if (opt.includes('farbe')) farben(def, id);
    if (opt.includes('staerke')) staerken(def, id);
    if (opt.includes('art')) arten(def, id);
    for (const o of eig) eigene(o);
    aktualisiere();

    if (fokus) {
      const f = el.querySelector(`[data-schluessel="${CSS.escape(fokus)}"]`);
      if (f) f.focus({ preventScroll: true });
    }
  }

  let geplant = false;
  function spaeterBauen() {
    if (geplant) return;
    geplant = true;
    requestAnimationFrame(() => { geplant = false; bauen(); });
  }

  window.addEventListener('pointerup', () => { ziehtRegler = false; });
  window.addEventListener('pointercancel', () => { ziehtRegler = false; });
  for (const ev of ['werkzeug', 'seite', 'seiten', 'sprache']) k.an(ev, spaeterBauen);
  k.an('stil', aktualisiere);
  k.an('kontextleiste', spaeterBauen);     // ein Werkzeug hat andere Optionen bekommen (z. B. anderes Zeichen gewählt)
  k.an('auswahl', aktualisiere);
  k.an('objekte', aktualisiere);
  k.an('einstellungen', () => {
    // während ein Regler gezogen wird, nur die Werte nachführen (Neuaufbau nähme ihn dem Finger weg)
    if (ziehtRegler) aktualisiere();
    else spaeterBauen();
  });
  bauen();
}
