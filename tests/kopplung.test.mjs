// kopplung.test.mjs – Tests des Pakets Handy-Kopplung (Abschnitt 7), laufen unter jsc (ohne Browser, ohne Netz).
// Geprüft: Base64, Link und Fragment, Nutzdaten-Prüfer, Stücke, Abgleich (Lamport, gleichzeitige Änderungen,
// Wiederverbinden ohne Doppelungen und Verluste), QR-Aufbau (Suchmuster, Zeitleisten, Formatinfo, Reed-Solomon, Kapazität).
// Die Verschlüsselung (Web Crypto) steht in kopplung-node.test.mjs (node --test), die Dekodierung des QR-Codes mit einem
// unabhängigen Dekodierer ebenfalls dort.
import { run, check } from './harness.mjs';
import { nachB64, vonB64, utf8Bytes, utf8Text, b64Laenge } from '../js/kopplung/b64.js';
import {
  baueLink, leseFragment, vergleichszahlAusBytes, pruefeNutz, zerlege, Sammler, fehlerSchluessel,
  RAUM_LAENGE, CODE_LAENGE, SCHLUESSEL_LAENGE, STUECK_ZEICHEN,
} from '../js/kopplung/protokoll.js';
import { Sync, groesser, schluesselVon, flach } from '../js/kopplung/sync.js';
import { qrMatrix, qrSvg, kapazitaet, reedSolomon, formatBits, versionBits, MAX_VERSION } from '../js/kopplung/qr.js';
import { neuesDokument } from '../js/modell/dokument.js';
import { anwenden } from '../js/modell/operationen.js';

const b22 = 'A'.repeat(22);
const b43 = 'B'.repeat(43);

run('kopplung: base64url', () => {
  const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255]);
  const t = nachB64(bytes);
  check(!/[+/=]/.test(t), 'nur URL-sichere Zeichen, ohne Füllzeichen');
  check(Array.from(vonB64(t)).join(',') === Array.from(bytes).join(','), 'Hin und zurück');
  check(nachB64(new Uint8Array(16)).length === 22 && b64Laenge(16) === 22 && b64Laenge(32) === 43, 'Längen 22 und 43');
  check(utf8Text(utf8Bytes('Größe ✓ 日本')) === 'Größe ✓ 日本', 'UTF-8 Hin und zurück');
  check(RAUM_LAENGE === 22 && CODE_LAENGE === 22 && SCHLUESSEL_LAENGE === 43, 'Längen laut Protokoll');
});

run('kopplung: Link und Fragment', () => {
  const l = baueLink('https://temmchen.github.io/geotafel/', b22, 'C'.repeat(22), b43);
  check(l === `https://temmchen.github.io/geotafel/?handy=1#r=${b22}&t=${'C'.repeat(22)}&k=${b43}`, 'Link wie im Protokoll');
  check(!l.split('#')[0].includes(b43), 'Schlüssel nie in Pfad oder Query');
  const f = leseFragment('#r=' + b22 + '&t=' + 'C'.repeat(22) + '&k=' + b43);
  check(f && f.raum === b22 && f.code === 'C'.repeat(22) && f.schluessel === b43 && f.freigabe === false, 'Fragment gelesen');
  const g = leseFragment(baueLink('x', b22, 'C'.repeat(22), b43, true).split('#')[1]);
  check(g && g.freigabe === true, 'Zusatz f=1 (Freigabe)');
  const o = leseFragment('r=' + b22 + '&k=' + b43);
  check(o && o.code === undefined, 'ohne Code (gemerkte Sitzung)');
  check(leseFragment('') === null && leseFragment('#r=x&k=y') === null, 'leer und zu kurz abgelehnt');
  check(leseFragment('#r=' + b22 + '&t=zu&k=' + b43) === null, 'falscher Code abgelehnt');
  check(leseFragment('#r=' + b22 + '+&k=' + b43) === null, 'ungültige Zeichen abgelehnt');
  check(vergleichszahlAusBytes(new Uint8Array([0, 7])) === '07' && vergleichszahlAusBytes(new Uint8Array([1, 0])) === '56', 'Vergleichszahl: 2 Bytes mod 100, zweistellig');
  check(fehlerSchluessel('code_benutzt') === 'kopplung.fehler.code_benutzt' && fehlerSchluessel('ausgedacht') === 'kopplung.fehler.unbekannt', 'Fehlerschlüssel');
});

run('kopplung: Nutzdaten prüfen', () => {
  check(pruefeNutz({ typ: 'hallo', name: 'iPhone' }) !== null, 'hallo gültig');
  check(pruefeNutz({ typ: 'hallo' }) === null, 'hallo ohne Namen abgelehnt');
  check(pruefeNutz({ typ: 'unbekannt' }) === null && pruefeNutz(null) === null && pruefeNutz([]) === null, 'Unbekanntes abgelehnt');
  check(pruefeNutz({ typ: 'befehl', name: 'seite_vor' }) !== null, 'Befehl gültig');
  check(pruefeNutz({ typ: 'befehl', name: 'format_c' }) === null, 'unbekannter Befehl abgelehnt');
  check(pruefeNutz({ typ: 'ops', uhr: 1, ops: [{ id: 'h1-0', uhr: 1, geraet: 'h1', op: { art: 'hinzufuegen', seite: 's', objekt: { id: 'a' } } }] }) !== null, 'ops gültig');
  check(pruefeNutz({ typ: 'ops', uhr: 1, ops: [{ id: 'h1-0', uhr: 1, geraet: 'h1', op: { art: 'zerstoere' } }] }) === null, 'ops mit fremder Operation abgelehnt');
  check(pruefeNutz({ typ: 'ops', uhr: 1, ops: [] }) === null, 'ops ohne Einträge abgelehnt');
});

run('kopplung: große Nachrichten in Stücken', () => {
  check(zerlege('kurz', 'm1') === null, 'kurz bleibt ein Stück');
  const text = 'x'.repeat(STUECK_ZEICHEN * 2 + 17);
  const st = zerlege(text, 'm2');
  check(st.length === 3 && st.every((s) => s.typ === 'stueck' && s.von === 3 && pruefeNutz(s) !== null), '3 gültige Stücke');
  const sam = new Sammler();
  check(sam.nimm('h1', st[2]) === null && sam.nimm('h1', st[0]) === null, 'unvollständig: nichts');
  check(sam.nimm('h1', st[0]) === null, 'Doppeltes zählt nicht doppelt');
  check(sam.nimm('h1', st[1]) === text, 'vollständig und in Reihenfolge zusammengesetzt');
  const s2 = new Sammler();
  s2.nimm('h1', st[0]); s2.nimm('h2', st[1]);
  check(s2.nimm('h2', st[2]) === null, 'Stücke zweier Absender mischen sich nicht');
});

// Hilfen für die Abgleich-Tests: ein „Gerät“ = Dokument + Sync; Nachrichten gehen über eine Warteschlange
function geraet(name, dok, post) {
  const g = { name, dok, post, sync: null };
  g.sync = new Sync({ geraet: name, wende: (op) => anwenden(g.dok, op), sende: (n) => post(g, n) });
  return g;
}
function lokal(g, op) { anwenden(g.dok, op); g.sync.lokal(op); }
function neuesPaar() {
  const a = neuesDokument('t');
  const b = JSON.parse(JSON.stringify(a));
  const q = [];
  const post = (von, n) => q.push({ von, n });
  const tafel = geraet('tafel', a, post);
  const handy = geraet('h1', b, post);
  const lies = () => { while (q.length) { const e = q.shift(); const ziel = e.von === tafel ? handy : tafel; ziel.sync.empfange(e.n); } };
  return { tafel, handy, q, lies };
}
const seiteId = (g) => g.dok.seiten[0].id;
const strich = (id, x) => ({ id, typ: 'strich', punkte: [x, 0, x + 10, 10], stil: { farbe: 'schwarz', staerke: 2 } });
const ids = (g) => g.dok.seiten[0].objekte.map((o) => o.id).sort().join(',');

run('kopplung: Abgleich – Lamport-Uhr und Versionen', () => {
  check(groesser([2, 'a'], [1, 'z']) && !groesser([1, 'a'], [1, 'a']) && groesser([1, 'b'], [1, 'a']) && groesser([0, ''], undefined), 'Vergleich: Uhr, dann Gerät');
  const { tafel, handy, lies } = neuesPaar();
  lokal(tafel, { art: 'hinzufuegen', seite: seiteId(tafel), objekt: strich('a', 0) });
  check(tafel.sync.uhr === 1, 'eigene Operation zählt die Uhr');
  lies();
  check(handy.sync.uhr === 1, 'Uhr zieht nach (Maximum)');
  lokal(handy, { art: 'hinzufuegen', seite: seiteId(handy), objekt: strich('b', 50) });
  check(handy.sync.uhr === 2, 'danach größer als alles Gesehene');
  lies();
  check(ids(tafel) === 'a,b' && ids(handy) === 'a,b', 'beide Seiten gleich');
  check(schluesselVon({ art: 'hinzufuegen', objekt: { id: 'q' } })[0] === 'o:q' && flach({ art: 'gruppe', ops: [{ art: 'entfernen', id: 'x' }, { art: 'entfernen', id: 'y' }] }).length === 2, 'Schlüssel und Gruppen');
});

run('kopplung: Abgleich – gleichzeitige Änderungen, jüngste gewinnt', () => {
  const { tafel, handy, lies } = neuesPaar();
  lokal(tafel, { art: 'hinzufuegen', seite: seiteId(tafel), objekt: strich('a', 0) });
  lies();
  // beide ändern dasselbe Objekt, ohne voneinander zu wissen
  lokal(tafel, { art: 'aendern', seite: seiteId(tafel), id: 'a', felder: { stil: { farbe: 'rot', staerke: 2 } } });
  lokal(handy, { art: 'aendern', seite: seiteId(handy), id: 'a', felder: { stil: { farbe: 'blau', staerke: 2 } } });
  lokal(handy, { art: 'aendern', seite: seiteId(handy), id: 'a', felder: { stil: { farbe: 'gruen', staerke: 2 } } });
  lies();
  const f = (g) => g.dok.seiten[0].objekte[0].stil.farbe;
  check(f(tafel) === f(handy), 'beide Seiten enden gleich: ' + f(tafel) + ' / ' + f(handy));
  check(f(tafel) === 'gruen', 'die größere Version (zweite Änderung des Handys) gewinnt');
  // gleichzeitiges Löschen und Ändern: einheitliches Ergebnis
  lokal(tafel, { art: 'entfernen', seite: seiteId(tafel), id: 'a' });
  lokal(handy, { art: 'aendern', seite: seiteId(handy), id: 'a', felder: { stil: { farbe: 'gelb', staerke: 2 } } });
  lies();
  check(ids(tafel) === ids(handy), 'Löschen gegen Ändern: gleicher Zustand');
});

run('kopplung: Abgleich – doppelt zugestellt ändert nichts (idempotent)', () => {
  const { tafel, handy, q, lies } = neuesPaar();
  lokal(handy, { art: 'hinzufuegen', seite: seiteId(handy), objekt: strich('a', 0) });
  const kopie = JSON.parse(JSON.stringify(q[0].n));
  lies();
  const vorher = ids(tafel);
  tafel.sync.empfange(kopie);
  tafel.sync.empfange(kopie);
  check(vorher === 'a' && ids(tafel) === 'a' && tafel.dok.seiten[0].objekte.length === 1, 'kein zweites Objekt');
});

run('kopplung: Abgleich – Wiederverbinden ohne Doppelungen und Verluste', () => {
  const { tafel, handy, q, lies } = neuesPaar();
  lokal(tafel, { art: 'hinzufuegen', seite: seiteId(tafel), objekt: strich('t1', 0) });
  lokal(handy, { art: 'hinzufuegen', seite: seiteId(handy), objekt: strich('h1', 20) });
  lies();
  check(ids(tafel) === 'h1,t1' && ids(handy) === 'h1,t1', 'Ausgangslage gleich');
  // Verbindung weg: beide ändern weiter, die Nachrichten gehen verloren
  lokal(tafel, { art: 'hinzufuegen', seite: seiteId(tafel), objekt: strich('t2', 40) });
  lokal(handy, { art: 'hinzufuegen', seite: seiteId(handy), objekt: strich('h2', 60) });
  lokal(handy, { art: 'entfernen', seite: seiteId(handy), id: 'h1' });
  q.length = 0;
  // neu verbunden: Tafel schickt ihre Momentaufnahme, das Handy übernimmt sie und sendet Fehlendes erneut
  const stand = { dok: JSON.parse(JSON.stringify(tafel.dok)), versionen: tafel.sync.versionenAlsObjekt(), uhr: tafel.sync.uhr };
  const fehlt = handy.sync.uebernimmStand(stand.versionen, stand.uhr);
  handy.dok = stand.dok;
  handy.sync.wiederhole(fehlt);
  handy.sync.sende({ typ: 'ops', ops: fehlt, uhr: handy.sync.uhr });
  lies();
  check(ids(tafel) === ids(handy), 'beide gleich: ' + ids(tafel) + ' / ' + ids(handy));
  check(ids(tafel) === 'h2,t1,t2', 'nichts verloren (h2, t2) und h1 bleibt gelöscht: ' + ids(tafel));
  // ein zweites Wiederverbinden mit unveränderter Lage ändert nichts
  const stand2 = { dok: JSON.parse(JSON.stringify(tafel.dok)), versionen: tafel.sync.versionenAlsObjekt(), uhr: tafel.sync.uhr };
  const fehlt2 = handy.sync.uebernimmStand(stand2.versionen, stand2.uhr);
  check(fehlt2.length === 0, 'nichts mehr zu senden');
  check(tafel.dok.seiten[0].objekte.length === 3, 'keine Doppelungen: ' + tafel.dok.seiten[0].objekte.length);
});

// QR-Aufbau
function bitsLesen(m, koord) { let v = 0; koord.forEach(([x, y], i) => { if (m.modul(x, y)) v |= 1 << i; }); return v; }
function rest(wert, gen, genLaenge) {
  // Polynomrest (Division über GF(2)): Wert mod Erzeuger
  let w = wert;
  for (let i = 31; i >= genLaenge - 1; i--) if ((w >> i) & 1) w ^= gen << (i - (genLaenge - 1));
  return w;
}

run('kopplung: QR-Aufbau', () => {
  const t = 'https://temmchen.github.io/geotafel/?handy=1#r=' + b22 + '&t=' + 'C'.repeat(22) + '&k=' + b43;
  const m = qrMatrix(t);
  const n = m.groesse;
  check(m.bytes === utf8Bytes(t).length && n === 17 + 4 * m.version, 'Größe 17 + 4 · Version: ' + n + ' / v' + m.version);
  check(m.version >= 1 && m.version <= MAX_VERSION && kapazitaet(m.version) >= m.bytes && (m.version === 1 || kapazitaet(m.version - 1) < m.bytes), 'kleinste passende Version');
  // Suchmuster: 7×7 Rahmen, 3×3 Kern in allen drei Ecken
  const such = (ox, oy) => {
    let ok = true;
    for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
      const rand = x === 0 || y === 0 || x === 6 || y === 6;
      const kern = x >= 2 && x <= 4 && y >= 2 && y <= 4;
      if (m.modul(ox + x, oy + y) !== (rand || kern)) ok = false;
    }
    return ok;
  };
  check(such(0, 0) && such(n - 7, 0) && such(0, n - 7), 'drei Suchmuster');
  // helle Trennstreifen um die Suchmuster
  let hell = true;
  for (let i = 0; i < 8; i++) { if (m.modul(7, i) || m.modul(i, 7) || m.modul(n - 8, i) || m.modul(n - 1 - i, 7) || m.modul(7, n - 1 - i) || m.modul(i, n - 8)) hell = false; }
  check(hell, 'Trennstreifen hell');
  // Zeitleisten
  let zeit = true;
  for (let i = 8; i < n - 8; i++) if (m.modul(i, 6) !== (i % 2 === 0) || m.modul(6, i) !== (i % 2 === 0)) zeit = false;
  check(zeit, 'Zeitleisten wechseln dunkel/hell');
  check(m.modul(8, n - 8), 'dunkles Einzelmodul');
  // Formatinfo: beide Kopien gleich dem BCH-Wert zur Maske; BCH-Rest ist 0
  const kopie1 = []; for (let i = 0; i <= 5; i++) kopie1.push([8, i]); kopie1.push([8, 7], [8, 8], [7, 8]); for (let i = 9; i < 15; i++) kopie1.push([14 - i, 8]);
  const kopie2 = []; for (let i = 0; i < 8; i++) kopie2.push([n - 1 - i, 8]); for (let i = 8; i < 15; i++) kopie2.push([8, n - 15 + i]);
  const f1 = bitsLesen(m, kopie1), f2 = bitsLesen(m, kopie2);
  check(f1 === f2 && f1 === formatBits(m.maske), 'Formatinfo zweimal gleich und passend zur Maske ' + m.maske);
  check(rest(f1 ^ 0x5412, 0x537, 11) === 0, 'Formatinfo: BCH-Rest 0');
  check(((f1 ^ 0x5412) >> 13) === 0, 'Fehlerkorrektur-Stufe M');
  // alle 8 Masken liefern gültige Formatinfo
  for (let mk = 0; mk < 8; mk++) check(rest(formatBits(mk) ^ 0x5412, 0x537, 11) === 0, 'BCH Maske ' + mk);
  // Versionsinfo ab Version 7
  for (let v = 7; v <= MAX_VERSION; v++) check(rest(versionBits(v), 0x1f25, 13) === 0 && (versionBits(v) >> 12) === v, 'Versionsinfo ' + v);
  const lang = qrMatrix('x'.repeat(kapazitaet(10)));
  check(lang.version === 10, 'Version 10 bei voller Kapazität');
  let verInfo = 0; const vk = [];
  for (let i = 0; i < 18; i++) vk.push([lang.groesse - 11 + (i % 3), Math.floor(i / 3)]);
  verInfo = bitsLesen(lang, vk);
  check(verInfo === versionBits(10), 'Versionsinfo im Bild (Version 10)');
  // Kapazitäten laut Norm (Stufe M, Byte-Modus)
  const soll = { 1: 14, 2: 26, 3: 42, 4: 62, 5: 84, 6: 106, 7: 122, 8: 152, 9: 180, 10: 213, 13: 331, 14: 362 };
  for (const v of Object.keys(soll)) check(kapazitaet(+v) === soll[v], 'Kapazität Version ' + v + ' = ' + soll[v] + ' (ist ' + kapazitaet(+v) + ')');
  let zuLang = false; try { qrMatrix('x'.repeat(kapazitaet(MAX_VERSION) + 1)); } catch (e) { zuLang = true; }
  check(zuLang, 'zu langer Text wird abgelehnt');
  const svg = qrSvg(m);
  check(svg.startsWith('<svg') && /#fff|#FFF|white/.test(svg), 'SVG mit weißem Grund');
  check(qrMatrix(t).modul(10, 10) === m.modul(10, 10) && qrMatrix(t).maske === m.maske, 'gleicher Text, gleiche Matrix');
});

run('kopplung: QR – Reed-Solomon', () => {
  // Syndrome des Codeworts (Daten + Prüfbytes) sind an den Nullstellen α^0..α^(n-1) alle 0
  const EXP = new Array(512), LOG = new Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const mal = (a, b) => (a && b) ? EXP[LOG[a] + LOG[b]] : 0;
  const daten = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
  for (const n of [10, 16, 22, 26, 30]) {
    const cw = daten.concat(reedSolomon(daten, n));
    let ok = true;
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (const b of cw) s = mal(s, EXP[i]) ^ b;
      if (s !== 0) ok = false;
    }
    check(ok && cw.length === daten.length + n, 'Syndrome 0 bei ' + n + ' Prüfbytes');
  }
  // bekanntes Beispiel aus der Norm (Version 1-M: 16 Datenbytes, 10 Prüfbytes)
  const bsp = reedSolomon([32, 65, 205, 69, 41, 220, 46, 128, 236], 17);
  check(bsp.join(',') === '42,159,74,221,244,169,239,150,138,70,237,85,224,96,74,219,61', 'bekanntes Beispiel: 9 Datenbytes, 17 Prüfbytes');
});

export {};

import { Folge } from '../js/kopplung/protokoll.js';

run('Kopplung: erneut eingespielte Nachrichten werden verworfen', () => {
  const f = new Folge();
  check(f.nimm('h1', ['a', 1]) && f.nimm('h1', ['a', 2]), 'steigende Nummern angenommen');
  check(!f.nimm('h1', ['a', 2]) && !f.nimm('h1', ['a', 1]), 'gleiche oder ältere Nummer verworfen');
  check(f.nimm('h1', ['b', 1]), 'neue Sitzung des Absenders angenommen');
  check(!f.nimm('h1', ['a', 3]), 'abgelöste Sitzung verworfen');
  check(f.nimm('tafel', ['a', 1]), 'je Absender getrennt');
  check(!f.nimm('h2', null) && !f.nimm('h2', ['x', 0]) && !f.nimm('h2', ['', 1]), 'ungültiger Zähler verworfen');
});
