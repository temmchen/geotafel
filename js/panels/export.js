// export.js – Fenster „Exportieren“: PNG (Ansicht, Seite, Auswahl; 1×, 2×, 4×), PDF aller oder gewählter Seiten
// (A4 hoch/quer oder passend, Rand, Seitenzahl), Druckansicht und „Tafel als Datei sichern“ (Aktion aus datei.js).
// Aktion 'exportieren' (Werkzeugleiste und Menü); Ereignis 'exportieren' öffnet bzw. schließt das Fenster.
// Die Wahl wird in localStorage ('geotafel.export') gemerkt. Heruntergeladen wird über einen Link mit Blob (geht
// auch in der Stick-Fassung unter file://); in Edge und Chrome wahlweise über die Dateiauswahl.
import { registriereAktion, aktion } from '../werkzeuge/register.js';
import { mitMassstaeben } from '../modell/typen-zeiger.js';
import { registriereSymbol } from '../oberflaeche/symbole.js';
import { fenster } from '../oberflaeche/fenster.js';
import { meldung } from '../oberflaeche/meldung.js';
import { ergaenze, uebersetze } from '../i18n.js';
import texte from '../sprachen/export.js';
import { mitNachschlag } from '../modell/typen-mass.js';
import '../modell/typen-bild.js';
import {
  pngErzeugen, ablegen, zeichneBereich, bereichAnsicht, bereichSeite, bereichAuswahl, inhaltsGrenzen, bilderBereit,
  seitenAusText, dateiStamm,
} from '../export/png.js';
import { pdfErzeugen, blattLage } from '../export/pdf-zeichner.js';
import { drucken } from '../export/drucken.js';
import { einrichten as bildEinrichten } from '../werkzeuge/bild.js';

const SPEICHER = 'geotafel.export';
const STANDARD = {
  art: 'png', bereich: 'seite', faktor: 2, papier: true, raster: true,
  format: 'a4hoch', rand: 10, seitenzahl: true, seitenWahl: 'alle', seitenText: '', waehlen: false,
};

registriereSymbol('exportieren',
  '<path d="M12 3.5v11"/><path d="M7.5 8L12 3.5 16.5 8"/><path d="M5 13.5v4.5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4.5"/>');

registriereAktion({ id: 'exportieren', leiste: false, gruppe: 'einfuegen', einfach: true, ausfuehren: (k) => k.melde('exportieren') });

// MARK: Fenster

let k = null;
let eingerichtet = false;

function liesWahl() {
  try { return { ...STANDARD, ...(JSON.parse(localStorage.getItem(SPEICHER) || '{}') || {}) }; } catch (e) { return { ...STANDARD }; }
}

function merkeWahl(w) {
  try { localStorage.setItem(SPEICHER, JSON.stringify(w)); } catch (e) { /* voll oder gesperrt */ }
}

export function einrichten(kontext) {
  k = kontext;
  if (eingerichtet) return;
  eingerichtet = true;
  ergaenze(texte);
  bildEinrichten(k);

  const wahl = liesWahl();
  const aktualisierer = [];
  const inhalt = document.createElement('div');
  inhalt.className = 'export einst';
  const f = fenster({ id: 'export', titel: 'export.titel', inhalt, breite: 420, hoehe: 640, klasse: 'fenster-export' });

  const setze = (name, wert) => { wahl[name] = wert; merkeWahl(wahl); aktualisiere(); };

  // MARK: Bausteine (Klassen wie im Fenster „Einstellungen“)

  function abschnitt(schluessel) {
    const s = document.createElement('section');
    s.className = 'einst-abschnitt';
    if (schluessel) {
      const h = document.createElement('h3');
      h.className = 'einst-ueberschrift';
      h.dataset.t = schluessel;
      s.append(h);
    }
    inhalt.append(s);
    return s;
  }

  let nr = 0;
  function zeile(ziel, schluessel, steuer) {
    const z = document.createElement('div');
    z.className = 'einst-zeile breit';
    const l = document.createElement('div');
    l.className = 'einst-beschriftung';
    const s = document.createElement('span');
    s.id = 'export-l' + (++nr);
    s.dataset.t = schluessel;
    l.append(s);
    steuer.setAttribute('aria-labelledby', s.id);
    z.append(l, steuer);
    ziel.append(z);
    return z;
  }

  /// Segmentwahl; werte = [{ wert, text (Schlüssel), aus?() }]
  function segment(name, werte) {
    const g = document.createElement('div');
    g.className = 'segment';
    g.setAttribute('role', 'radiogroup');
    const knoepfe = werte.map((w) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'segment-knopf';
      b.setAttribute('role', 'radio');
      b.dataset.wert = String(w.wert);
      const s = document.createElement('span');
      s.dataset.t = w.text;
      b.append(s);
      b.addEventListener('click', () => setze(name, w.wert));
      g.append(b);
      return b;
    });
    g.addEventListener('keydown', (e) => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!d) return;
      e.preventDefault();
      const frei = knoepfe.filter((b) => !b.disabled);
      const i = frei.indexOf(document.activeElement);
      const n = frei[(Math.max(0, i) + d + frei.length) % frei.length];
      n.focus();
      n.click();
    });
    aktualisierer.push(() => {
      knoepfe.forEach((b, i) => {
        const w = werte[i];
        b.disabled = !!(w.aus && w.aus());
        const an = w.wert === wahl[name];
        b.setAttribute('aria-checked', String(an));
        b.tabIndex = an ? 0 : -1;
      });
    });
    return g;
  }

  function schalter(name) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'umschalter';
    b.setAttribute('role', 'switch');
    b.innerHTML = '<span class="umschalter-knopf" aria-hidden="true"></span>';
    b.addEventListener('click', () => setze(name, !wahl[name]));
    aktualisierer.push(() => b.setAttribute('aria-checked', String(!!wahl[name])));
    return b;
  }

  // MARK: Inhalt

  const sArt = abschnitt('export.was');
  zeile(sArt, 'export.art', segment('art', [
    { wert: 'png', text: 'export.art.png' },
    { wert: 'pdf', text: 'export.art.pdf' },
    { wert: 'druck', text: 'export.art.druck' },
    { wert: 'datei', text: 'export.art.datei' },
  ]));
  const hinweis = document.createElement('p');
  hinweis.className = 'einst-text export-hinweis';
  sArt.append(hinweis);

  const sPng = abschnitt('export.png');
  zeile(sPng, 'export.bereich', segment('bereich', [
    { wert: 'ansicht', text: 'export.bereich.ansicht' },
    { wert: 'seite', text: 'export.bereich.seite' },
    { wert: 'auswahl', text: 'export.bereich.auswahl', aus: () => !k.zustand.auswahl.size },
  ]));
  zeile(sPng, 'export.aufloesung', segment('faktor', [
    { wert: 1, text: 'export.faktor.1' },
    { wert: 2, text: 'export.faktor.2' },
    { wert: 4, text: 'export.faktor.4' },
  ]));

  const sBlatt = abschnitt('export.blatt');
  zeile(sBlatt, 'export.format', segment('format', [
    { wert: 'a4hoch', text: 'export.format.a4hoch' },
    { wert: 'a4quer', text: 'export.format.a4quer' },
    { wert: 'passend', text: 'export.format.passend', aus: () => wahl.art === 'druck' },
  ]));
  zeile(sBlatt, 'export.rand', segment('rand', [0, 10, 15, 20].map((r) => ({ wert: r, text: 'export.rand.' + r }))));
  zeile(sBlatt, 'export.seiten', segment('seitenWahl', [
    { wert: 'alle', text: 'export.seiten.alle' },
    { wert: 'aktuelle', text: 'export.seiten.aktuelle' },
    { wert: 'auswahl', text: 'export.seiten.auswahl' },
  ]));
  const seitenFeld = document.createElement('input');
  seitenFeld.type = 'text';
  seitenFeld.className = 'export-seitenfeld';
  seitenFeld.inputMode = 'numeric';
  seitenFeld.dataset.tPlatz = 'export.seiten.platz';
  seitenFeld.value = wahl.seitenText || '';
  seitenFeld.addEventListener('input', () => { wahl.seitenText = seitenFeld.value; merkeWahl(wahl); zeichneVorschau(); });
  seitenFeld.addEventListener('keydown', (e) => e.stopPropagation());
  const zeileSeitenFeld = zeile(sBlatt, 'export.seiten.welche', seitenFeld);
  const zeileSeitenzahl = zeile(sBlatt, 'export.seitenzahl', schalter('seitenzahl'));

  const sPapier = abschnitt('export.inhalt');
  zeile(sPapier, 'export.papier', schalter('papier'));
  const zeileRaster = zeile(sPapier, 'export.raster', schalter('raster'));
  const zeileWaehlen = typeof window.showSaveFilePicker === 'function' ? zeile(sPapier, 'export.waehlen', schalter('waehlen')) : null;

  const sVorschau = abschnitt('export.vorschau');
  const vorschau = document.createElement('canvas');
  vorschau.className = 'export-vorschau';
  vorschau.setAttribute('role', 'img');
  sVorschau.append(vorschau);
  const masse = document.createElement('p');
  masse.className = 'einst-hinweis export-masse';
  sVorschau.append(masse);

  const fuss = document.createElement('div');
  fuss.className = 'export-fuss';
  const los = document.createElement('button');
  los.type = 'button';
  los.className = 'knopf haupt export-los';
  los.addEventListener('click', () => ausfuehren());
  const stand = document.createElement('p');
  stand.className = 'export-stand';
  stand.setAttribute('role', 'status');
  stand.setAttribute('aria-live', 'polite');
  fuss.append(los, stand);
  inhalt.append(fuss);

  // MARK: Ablauf

  function gewaehlteSeiten() {
    const n = k.zustand.dok.seiten.length;
    if (wahl.seitenWahl === 'aktuelle') return [k.zustand.seitenIndex];
    if (wahl.seitenWahl === 'auswahl') {
      const l = seitenAusText(wahl.seitenText, n);
      return l.length ? l : [k.zustand.seitenIndex];
    }
    return Array.from({ length: n }, (_, i) => i);
  }

  function aktualisiere() {
    const art = wahl.art;
    if (art === 'druck' && wahl.format === 'passend') wahl.format = 'a4hoch';
    if (wahl.bereich === 'auswahl' && !k.zustand.auswahl.size) wahl.bereich = 'seite';
    sPng.hidden = art !== 'png';
    sBlatt.hidden = art !== 'pdf' && art !== 'druck';
    sPapier.hidden = art === 'datei';
    sVorschau.hidden = art === 'datei';
    zeileSeitenFeld.hidden = wahl.seitenWahl !== 'auswahl';
    zeileSeitenzahl.hidden = art !== 'pdf';
    zeileRaster.hidden = !wahl.papier;
    if (zeileWaehlen) zeileWaehlen.hidden = art === 'druck';
    hinweis.dataset.t = 'export.hinweis.' + art;
    los.dataset.t = 'export.los.' + art;
    for (const fn of aktualisierer) fn();
    uebersetze(inhalt);
    los.setAttribute('aria-label', los.textContent);
    zeichneVorschau();
  }

  let plan = 0;
  function zeichneVorschau() {
    if (!f.offen || plan) return;
    plan = requestAnimationFrame(() => { plan = 0; male(); });
  }

  function male() {
    if (wahl.art === 'datei') return;
    const dpr = window.devicePixelRatio || 1;
    const B = Math.max(200, Math.min(360, inhalt.clientWidth - 8)), H = Math.round(B * 0.62);
    vorschau.width = Math.round(B * dpr);
    vorschau.height = Math.round(H * dpr);
    vorschau.style.width = B + 'px';
    vorschau.style.height = H + 'px';
    const ctx = vorschau.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, vorschau.width, vorschau.height);
    const papier = wahl.papier, raster = papier && wahl.raster;
    const palette = k.einstellungen.palette;
    if (wahl.art === 'png') {
      const seite = k.seite();
      const b = wahl.bereich === 'ansicht' ? bereichAnsicht(k)
        : (wahl.bereich === 'auswahl' && bereichAuswahl(k)) || bereichSeite(k, seite);
      const w = b.bereich[2] - b.bereich[0], h = b.bereich[3] - b.bereich[1];
      const m = Math.min(B / w, H / h);
      const vx = (B - w * m) / 2 * dpr, vy = (H - h * m) / 2 * dpr;
      if (!papier) zeichneSchach(ctx, vx, vy, w * m * dpr, h * m * dpr);
      mitMassstaeben(seite.massstaebe, () => mitNachschlag(seite.objekte, () => zeichneBereich(ctx, seite, { bereich: b.bereich, massstab: m, faktor: dpr, versatz: [vx, vy], papier, raster, objekte: b.objekte, palette })));
      const px = Math.round(w * b.massstab * Math.min(wahl.faktor, 8192 / Math.max(w * b.massstab, h * b.massstab)));
      const py = Math.round(h * b.massstab * Math.min(wahl.faktor, 8192 / Math.max(w * b.massstab, h * b.massstab)));
      masse.textContent = k.t('export.pixel', px, py);
      vorschau.setAttribute('aria-label', k.t('export.vorschau') + ': ' + masse.textContent);
      return;
    }
    // PDF und Druck: das erste gewählte Blatt
    const liste = gewaehlteSeiten();
    const seite = k.zustand.dok.seiten[liste[0]] || k.seite();
    const lage = blattLage(inhaltsGrenzen(seite, wahl.format === 'passend' ? 10 : 5), {
      format: wahl.format, rand: wahl.rand, seitenzahl: wahl.art === 'pdf' && wahl.seitenzahl,
    });
    const s = Math.min((B - 8) / lage.breite, (H - 8) / lage.hoehe);
    const ox = (B - lage.breite * s) / 2, oy = (H - lage.hoehe * s) / 2;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.25)';
    ctx.shadowBlur = 6;
    ctx.fillRect(ox, oy, lage.breite * s, lage.hoehe * s);
    ctx.shadowBlur = 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const [fx, fy] = lage.flaeche;
    const m = lage.k * s;     // Bildschirmpixel je mm
    mitMassstaeben(seite.massstaebe, () => mitNachschlag(seite.objekte, () => zeichneBereich(ctx, seite, {
      bereich: lage.bereich, massstab: m, faktor: dpr, versatz: [(ox + fx * s) * dpr, (oy + fy * s) * dpr], papier, raster, palette,
    })));
    if (lage.nummer) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#777';
      ctx.font = `${Math.max(6, 9 * s)}px Helvetica, Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(`1 / ${liste.length}`, ox + lage.nummer[0] * s, oy + (lage.hoehe - lage.nummer[1]) * s);
    }
    masse.textContent = k.t('export.blaetter', liste.length);
    vorschau.setAttribute('aria-label', k.t('export.vorschau') + ': ' + masse.textContent);
  }

  function zeichneSchach(ctx, x, y, b, h) {
    const q = 8 * (window.devicePixelRatio || 1);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, b, h);
    ctx.clip();
    for (let j = 0; j * q < h; j++) {
      for (let i = 0; i * q < b; i++) {
        ctx.fillStyle = (i + j) % 2 ? '#e4e4e4' : '#ffffff';
        ctx.fillRect(x + i * q, y + j * q, q, q);
      }
    }
    ctx.restore();
  }

  function stamm() {
    return dateiStamm(k.zustand.dok.titel, k.t('export.ohneTitel'));
  }

  let laeuft = false;
  async function ausfuehren() {
    if (laeuft) return;
    laeuft = true;
    los.disabled = true;
    stand.textContent = k.t('export.arbeitet');
    try {
      if (wahl.art === 'datei') {
        const a = aktion('dateiSichern');
        if (a) a.ausfuehren(k);
        stand.textContent = '';
        f.schliessen();
        return;
      }
      if (wahl.art === 'png') {
        const r = await pngErzeugen(k, { art: wahl.bereich, faktor: wahl.faktor, papier: wahl.papier, raster: wahl.raster });
        const nr = k.zustand.seitenIndex + 1;
        const name = `${stamm()} – ${k.t('export.seite')} ${nr}.png`;
        if (await ablegen(r.blob, name, { waehlen: wahl.waehlen, mime: 'image/png', endung: '.png', beschreibung: 'PNG' })) {
          stand.textContent = k.t('export.fertig.png', r.breite, r.hoehe);
        } else stand.textContent = '';
      } else if (wahl.art === 'pdf') {
        const r = await pdfErzeugen(k, {
          format: wahl.format, rand: wahl.rand, seitenzahl: wahl.seitenzahl, seiten: gewaehlteSeiten(), papier: wahl.papier, raster: wahl.raster,
        });
        if (await ablegen(r.blob, stamm() + '.pdf', { waehlen: wahl.waehlen, mime: 'application/pdf', endung: '.pdf', beschreibung: 'PDF' })) {
          stand.textContent = k.t('export.fertig.pdf', r.seiten);
          if (r.gerastert.length) meldung(k.t('export.gerastert', r.gerastert.map((g) => g.seite + 1).join(', ')), { dauer: 8000 });
        } else stand.textContent = '';
      } else if (wahl.art === 'druck') {
        await bilderBereit(gewaehlteSeiten().map((i) => k.zustand.dok.seiten[i]));
        await drucken(k, { format: wahl.format, rand: wahl.rand, seiten: gewaehlteSeiten(), papier: wahl.papier, raster: wahl.raster });
        stand.textContent = '';
      }
    } catch (e) {
      if (typeof console !== 'undefined') console.error(e);
      stand.textContent = '';
      meldung(k.t('export.fehler'), { dauer: 8000, art: 'fehler' });
    } finally {
      laeuft = false;
      los.disabled = false;
    }
  }

  k.an('exportieren', () => { if (f.offen) f.schliessen(); else { f.oeffnen(); aktualisiere(); } });
  k.an('auswahl', () => { if (f.offen) aktualisiere(); });
  k.an('seite', zeichneVorschau);
  k.an('seiten', zeichneVorschau);
  k.an('objekte', zeichneVorschau);
  k.an('kamera', () => { if (wahl.art === 'png' && wahl.bereich === 'ansicht') zeichneVorschau(); });
  k.an('sprache', () => { if (f.offen) aktualisiere(); });
  aktualisiere();
  if (f.offen) zeichneVorschau();
}

/// für Tests und andere Module: Export ohne Fenster
export { pngErzeugen, pdfErzeugen, drucken };
