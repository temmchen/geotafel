// stick-ablage.test.mjs – Ablage der Tafeln auf dem verschlüsselten Schulstick (js/speicher/stick.js): Erkennung der
// Umgebung, gedrosseltes Schreiben, Löschen, Fehlerfall und das Laden beim Start. Läuft mit JavaScriptCore; auch allein:
//   /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc -m tests/stick-ablage.test.mjs
import { section, check, results, report } from './harness.mjs';
import { Ablage, ladeVomStick, dateiPfad, istEntfernt, istHuelle, bytes, kennungAus, tafelName, sichtbarerPfad, RUHE, TAKT, WIEDER } from '../js/speicher/stick.js';
import { istStick, istDatei, istSchulstick } from '../js/kern/umgebung.js';
import { baueHuelle } from '../js/speicher/nativ.js';

const allein = results.sections.length === 0;

section('Schulstick: Umgebung');
{
  const ort = (href) => { const m = /^(\w+:)\/\/([^/:]*|\[[^\]]*\])(?::\d+)?(\/[^?#]*)?/.exec(href); return { protocol: m[1], hostname: m[2], pathname: m[3] || '/' }; };
  check(istSchulstick(ort('http://localhost:51234/Geotafel.html')), 'localhost mit Geotafel.html ist der Schulstick');
  check(istSchulstick(ort('http://127.0.0.1:8123/Geotafel.html')), '127.0.0.1 ebenso');
  check(!istSchulstick(ort('http://localhost:8000/index.html')), 'Entwicklungsserver mit index.html nicht');
  check(!istSchulstick(ort('https://temmchen.github.io/geotafel/')), 'Internet-Fassung nicht');
  check(!istSchulstick(ort('https://example.org/Geotafel.html')), 'fremder Rechner nicht');
  check(!istSchulstick({ protocol: 'file:', hostname: '', pathname: '/Volumes/S/Geotafel.html' }), 'Datei nicht');
  check(istDatei({ protocol: 'file:', hostname: '', pathname: '/x/Geotafel.html' }) && istStick({ protocol: 'file:', hostname: '', pathname: '/x' }), 'Datei bleibt Stick-Fassung');
  check(istStick(ort('http://localhost:51234/Geotafel.html')) && !istStick(ort('https://temmchen.github.io/geotafel/')), 'Schulstick zählt als Stick-Fassung');
  check(!istStick(null) && !istSchulstick(null), 'ohne Ort: nein');
}

/// Uhr und Zeitgeber von Hand; `halte` lässt Antworten warten, bis w.loese() sie freigibt
function welt(ordner = '') {
  const w = { zeit: 1000, timer: [], n: 0, anfragen: [], antwort: () => ({ ok: true }), staende: [], marken: [], halte: false, offen: [], stand: 0 };
  w.jetzt = () => w.zeit;
  w.spaeter = (fn, ms) => { const t = { id: ++w.n, um: w.zeit + ms, fn }; w.timer.push(t); return t.id; };
  w.abbrechen = (id) => { w.timer = w.timer.filter((t) => t.id !== id); };
  w.vor = async (ms) => {
    w.zeit += ms;
    const reif = w.timer.filter((t) => t.um <= w.zeit);
    w.timer = w.timer.filter((t) => t.um > w.zeit);
    for (const t of reif) t.fn();
    if (!w.halte) await w.ablage.kette;
    else for (let i = 0; i < 5; i++) await Promise.resolve();
  };
  w.loese = async () => { const o = w.offen; w.offen = []; for (const f of o) f(); await w.ablage.kette; };
  w.hole = (pfad, opt = {}) => {
    w.anfragen.push({ pfad, methode: opt.method || 'GET', body: opt.body, kopf: opt.headers || {}, keepalive: !!opt.keepalive });
    const antwort = () => w.antwort(pfad, opt);
    if (!w.halte) return new Promise((gut, schlecht) => { try { gut(antwort()); } catch (e) { schlecht(e); } });
    return new Promise((gut, schlecht) => { w.offen.push(() => { try { gut(antwort()); } catch (e) { schlecht(e); } }); });
  };
  w.ablage = new Ablage({ ordner, hole: w.hole, jetzt: w.jetzt, spaeter: w.spaeter, abbrechen: w.abbrechen, marke: () => w.stand, melde: (s) => { w.staende.push(s.art); if (s.marke !== undefined) w.marken.push(s.marke); } });
  return w;
}
const huelle = (id, stempel, extra = {}) => baueHuelle({ id, stempel, titel: 'T', geaendert: stempel, ...extra }, extra.entfernt ? null : '{"seiten":[]}');
const letzter = (w) => w.staende[w.staende.length - 1];
const gesendet = (w, i) => JSON.parse(w.anfragen[i].body);

section('Schulstick: Schreiben nach Ruhe');
{
  const w = welt();
  w.stand = 7;
  w.ablage.nimm({ art: 'schreibe', id: 'abcd1234', stempel: 5, text: huelle('abcd1234', 5) });
  check(w.staende[0] === 'sichert' && w.ablage.offen, 'meldet sofort „sichert“');
  await w.vor(RUHE - 1);
  check(w.anfragen.length === 0, 'während der Ruhezeit wird noch nicht geschrieben');
  await w.vor(1);
  check(w.anfragen.length === 1 && w.anfragen[0].methode === 'POST', 'nach der Ruhezeit geht die Tafel auf den Stick');
  check(w.anfragen[0].pfad === '_stick/datei?pfad=' + encodeURIComponent('tafeln/abcd1234.json'), 'Pfad tafeln/<Kennung>.json');
  check(w.anfragen[0].kopf['X-Schulstick'] === '1' && !w.anfragen[0].keepalive, 'Kopfzeile X-Schulstick, im Normalfall ohne keepalive');
  check(gesendet(w, 0).id === 'abcd1234', 'Inhalt ist die Hülle');
  check(letzter(w) === 'gesichert' && w.ablage.geschrieben === 1 && !w.ablage.offen, 'danach „gesichert“');
  check(w.marken.length === 1 && w.marken[0] === 7, 'der Erfolg nennt den Stand, den die Fassung enthielt');

  // Änderungen in dichter Folge: die Ruhezeit beginnt jedes Mal neu, geschrieben wird nur die jüngste Fassung
  for (const s of [6, 7, 8]) { w.ablage.nimm({ art: 'schreibe', id: 'abcd1234', stempel: s, text: huelle('abcd1234', s) }); await w.vor(1000); }
  check(w.anfragen.length === 1, 'solange weiter gezeichnet wird, wartet die Ablage');
  await w.vor(RUHE);
  check(w.anfragen.length === 2 && gesendet(w, 1).stempel === 8, 'nach der Ruhe genau einmal, mit der jüngsten Fassung');

  // ununterbrochenes Zeichnen: spätestens nach TAKT wird trotzdem geschrieben
  const vorher = w.anfragen.length;
  let s = 20;
  for (let t = 0; t < TAKT + 2000; t += 1000) { w.ablage.nimm({ art: 'schreibe', id: 'abcd1234', stempel: ++s, text: huelle('abcd1234', s) }); await w.vor(1000); }
  check(w.anfragen.length >= vorher + 1, 'spätestens nach dem Takt wird auch ohne Ruhe geschrieben');
  await w.vor(TAKT);
  check(gesendet(w, w.anfragen.length - 1).stempel === s, 'am Ende liegt die jüngste Fassung auf dem Stick');

  // andere Nachrichten des Abgleichs braucht der Stick nicht
  const n = w.anfragen.length;
  w.ablage.nimm({ art: 'bereit' }); w.ablage.nimm({ art: 'quittung', id: 'x' }); w.ablage.nimm(null);
  await w.vor(TAKT);
  check(w.anfragen.length === n, '„bereit“ und „quittung“ schreiben nichts');
}

section('Schulstick: sofort beim Verlassen');
{
  const w = welt();
  w.halte = true;                                   // der Stick antwortet nicht mehr rechtzeitig: die Seite ist gleich weg
  w.ablage.nimm({ art: 'schreibe', id: 'abcd1234', stempel: 5, text: huelle('abcd1234', 5) });
  w.ablage.nimm({ art: 'schreibe', id: 'zweite0001', stempel: 6, text: huelle('zweite0001', 6) });
  w.ablage.setzeEilig(true);
  check(w.anfragen.length === 2, 'beim Verbergen gehen alle wartenden Tafeln im selben Augenblick hinaus');
  check(w.anfragen.every((a) => a.keepalive), 'kleine Tafeln mit keepalive (überleben das Schließen)');
  check(w.timer.length === 0, 'kein Zeitgeber bleibt übrig');
  // eine Meldung, die erst nach dem Verbergen eintrifft (Autospeichern → Abgleich), wartet nicht auf einen Zeitgeber
  w.ablage.nimm({ art: 'schreibe', id: 'abcd1234', stempel: 7, text: huelle('abcd1234', 7) });
  check(w.anfragen.length === 3 && gesendet(w, 2).stempel === 7, 'verborgen: neue Meldung geht sofort hinaus, auch wenn die vorige noch läuft');
  // endgültiges Löschen beim Verlassen
  w.ablage.orte.set('dritte0001', dateiPfad('dritte0001'));
  w.ablage.nimm({ art: 'schreibe', id: 'dritte0001', stempel: 8, text: huelle('dritte0001', 8, { entfernt: true }) });
  check(w.anfragen.length === 4 && w.anfragen[3].methode === 'DELETE' && w.anfragen[3].keepalive, 'auch das Entfernen geht sofort und mit keepalive');
  await w.loese();
  check(!w.ablage.offen && letzter(w) === 'gesichert', 'nach den Antworten ist nichts mehr offen');
  // große Tafel: keepalive wäre abgelehnt worden
  const gross = baueHuelle({ id: 'grosse0001', stempel: 9 }, JSON.stringify({ seiten: [], fuell: 'ä'.repeat(40000) }));
  check(bytes(gross) > 60000 && gross.length < 60000, 'Größe zählt in Bytes, nicht in Zeichen');
  w.ablage.nimm({ art: 'schreibe', id: 'grosse0001', stempel: 9, text: gross });
  check(w.anfragen[w.anfragen.length - 1].keepalive === false, 'große Tafel geht ohne keepalive hinaus');
  await w.loese();
  w.ablage.setzeEilig(false);
  w.ablage.nimm({ art: 'schreibe', id: 'abcd1234', stempel: 10, text: huelle('abcd1234', 10) });
  const n = w.anfragen.length;
  await w.vor(0);
  check(w.anfragen.length === n, 'wieder sichtbar: es gilt wieder die Ruhezeit');
}

section('Schulstick: endgültig entfernt');
{
  const w = welt();
  const t = huelle('abcd1234', 9, { entfernt: true });
  check(istEntfernt(t) && !istEntfernt(huelle('abcd1234', 9)) && !istEntfernt('kein json') && !istEntfernt(null), 'Marke „entfernt“ wird erkannt');
  w.ablage.nimm({ art: 'schreibe', id: 'abcd1234', stempel: 8, text: huelle('abcd1234', 8) });
  await w.vor(RUHE);
  w.ablage.nimm({ art: 'schreibe', id: 'abcd1234', stempel: 9, text: t });
  await w.vor(RUHE);
  check(w.anfragen.length === 2 && w.anfragen[1].methode === 'DELETE' && w.anfragen[1].body === undefined, 'endgültig gelöschte Tafel wird vom Stick entfernt');
  check(w.anfragen[1].kopf['X-Schulstick'] === '1' && w.anfragen[1].pfad.endsWith(encodeURIComponent(dateiPfad('abcd1234'))), 'gleicher Pfad, gleiche Kopfzeile');
  check(!w.ablage.orte.has('abcd1234') && !w.ablage.offen, 'danach kennt die Ablage keinen Ort mehr');
  // eine Tafel, die nie auf dem Stick lag, braucht keine Anfrage
  w.ablage.nimm({ art: 'schreibe', id: 'niedort001', stempel: 9, text: huelle('niedort001', 9, { entfernt: true }) });
  await w.vor(RUHE);
  check(w.anfragen.length === 2 && !w.ablage.offen && letzter(w) === 'gesichert', 'nie abgelegte Tafel: nichts zu entfernen');
}

section('Schulstick: sichtbarer Ordner mit Namen');
{
  check(tafelName('Kräfte am Balken') === 'Kräfte am Balken', 'Titel wird zum Dateinamen');
  check(tafelName('a/b:c*?"<>|(x)') === 'a-b-c-x-', 'unerlaubte Zeichen und Klammern werden ersetzt');
  check(!tafelName('Wiederholung ... Teil 2').includes('..') && !tafelName('Aufgabe 1..3').includes('..') && tafelName('Ende..') === 'Ende…', 'Punktfolgen werden ersetzt (der Stick lehnt „..“ ab)');
  check(tafelName('...') === 'Tafel' && tafelName('Satz.') === 'Satz', 'nur Punkte: kein Name; Punkt am Ende fällt weg');
  { const lang = tafelName('x'.repeat(79) + '😀😀'); let heil = true; try { encodeURIComponent(lang); } catch (e) { heil = false; } check(heil && Array.from(lang).length === 80, 'gekürzt wird nach Zeichen, nie mitten in einem Emoji'); }
  check(/^Tafel \d{4}-\d{2}-\d{2}$/.test(tafelName('', 1766150000000)) && tafelName('', 0) === 'Tafel', 'ohne Titel: „Tafel <Datum>“');
  check(kennungAus('Ablage/Geotafel/Kräfte (abcd1234).geotafel') === 'abcd1234' && kennungAus('Ablage/Geotafel/x.geotafel') === null, 'Kennung steht im Dateinamen');
  const p1 = sichtbarerPfad('Ablage/Geotafel', 'abcd1234', baueHuelle({ id: 'abcd1234', stempel: 1, titel: 'Kräfte' }, '{}'));
  check(p1 === 'Ablage/Geotafel/Kräfte (abcd1234).geotafel' && kennungAus(p1) === 'abcd1234', 'Pfad „<Ordner>/<Titel> (<Kennung>).geotafel“');
  check(sichtbarerPfad('Ablage/Geotafel', 'abcd1234', baueHuelle({ id: 'abcd1234', stempel: 1, titel: 'Kräfte', geloescht: 5 }, '{}')) === 'Ablage/Geotafel/Papierkorb/Kräfte (abcd1234).geotafel', 'Tafeln im Papierkorb liegen im Unterordner');

  const w = welt('Ablage/Geotafel');
  const pfad = (i) => decodeURIComponent(w.anfragen[i].pfad.split('pfad=')[1]);
  w.ablage.nimm({ art: 'schreibe', id: 'abcd1234', stempel: 1, text: baueHuelle({ id: 'abcd1234', stempel: 1, titel: 'Kräfte' }, '{"seiten":[]}') });
  await w.vor(RUHE);
  check(w.anfragen.length === 1 && w.anfragen[0].methode === 'POST' && pfad(0) === 'Ablage/Geotafel/Kräfte (abcd1234).geotafel', 'schreibt unter dem Namen der Tafel');
  // gleiche Tafel, gleicher Titel: dieselbe Datei
  w.ablage.nimm({ art: 'schreibe', id: 'abcd1234', stempel: 2, text: baueHuelle({ id: 'abcd1234', stempel: 2, titel: 'Kräfte' }, '{"seiten":[]}') });
  await w.vor(RUHE);
  check(w.anfragen.length === 2 && pfad(1) === pfad(0), 'ohne Umbenennen bleibt es dieselbe Datei');
  // umbenannt: neue Datei, alte weg
  w.ablage.nimm({ art: 'schreibe', id: 'abcd1234', stempel: 3, text: baueHuelle({ id: 'abcd1234', stempel: 3, titel: 'Momente' }, '{"seiten":[]}') });
  await w.vor(RUHE);
  check(w.anfragen.length === 4 && w.anfragen[2].methode === 'POST' && pfad(2) === 'Ablage/Geotafel/Momente (abcd1234).geotafel', 'umbenannt: Datei mit dem neuen Namen');
  check(w.anfragen[3].methode === 'DELETE' && pfad(3) === 'Ablage/Geotafel/Kräfte (abcd1234).geotafel' && w.ablage.reste.size === 0, '… und die Datei mit dem alten Namen wird entfernt');
  // in den Papierkorb: Datei wandert in den Unterordner
  w.ablage.nimm({ art: 'schreibe', id: 'abcd1234', stempel: 4, text: baueHuelle({ id: 'abcd1234', stempel: 4, titel: 'Momente', geloescht: 4 }, '{"seiten":[]}') });
  await w.vor(RUHE);
  check(pfad(4) === 'Ablage/Geotafel/Papierkorb/Momente (abcd1234).geotafel' && w.anfragen[5].methode === 'DELETE' && pfad(5) === 'Ablage/Geotafel/Momente (abcd1234).geotafel', 'Papierkorb: in den Unterordner verschoben');
  // endgültig gelöscht: die Datei im Papierkorb verschwindet
  w.ablage.nimm({ art: 'schreibe', id: 'abcd1234', stempel: 5, text: huelle('abcd1234', 5, { entfernt: true }) });
  await w.vor(RUHE);
  check(w.anfragen.length === 7 && w.anfragen[6].methode === 'DELETE' && pfad(6) === 'Ablage/Geotafel/Papierkorb/Momente (abcd1234).geotafel', 'endgültig gelöscht: Datei im Papierkorb entfernt');

  // das Entfernen der alten Datei scheitert: sie bleibt vorgemerkt und geht beim nächsten Schreiben weg
  const v = welt('Ablage/Geotafel');
  const vp = (i) => decodeURIComponent(v.anfragen[i].pfad.split('pfad=')[1]);
  v.ablage.nimm({ art: 'schreibe', id: 'abcd1234', stempel: 1, text: baueHuelle({ id: 'abcd1234', stempel: 1, titel: 'A' }, '{}') });
  await v.vor(RUHE);
  v.antwort = (p, o) => ({ ok: o.method !== 'DELETE' });
  v.ablage.nimm({ art: 'schreibe', id: 'abcd1234', stempel: 2, text: baueHuelle({ id: 'abcd1234', stempel: 2, titel: 'B' }, '{}') });
  await v.vor(RUHE);
  check(v.ablage.reste.size === 1 && !v.ablage.offen && letzter(v) === 'gesichert', 'gescheitertes Aufräumen ist kein Sicherungsfehler, bleibt aber vorgemerkt');
  v.antwort = () => ({ ok: true });
  v.ablage.nimm({ art: 'schreibe', id: 'abcd1234', stempel: 3, text: baueHuelle({ id: 'abcd1234', stempel: 3, titel: 'B' }, '{}') });
  await v.vor(RUHE);
  const le = v.anfragen[v.anfragen.length - 1];
  check(le.methode === 'DELETE' && vp(v.anfragen.length - 1) === 'Ablage/Geotafel/A (abcd1234).geotafel' && v.ablage.reste.size === 0, 'beim nächsten Schreiben wird nachgeräumt');
}

section('Schulstick: Fehler und Wiederholung');
{
  const w = welt();
  w.antwort = () => ({ ok: false, status: 400 });
  w.ablage.nimm({ art: 'schreibe', id: 'abcd1234', stempel: 5, text: huelle('abcd1234', 5) });
  await w.vor(RUHE);
  check(letzter(w) === 'fehler' && w.ablage.fehler && w.ablage.offen, 'abgelehntes Schreiben meldet „fehler“, die Fassung bleibt offen');
  await w.vor(WIEDER);
  check(w.anfragen.length === 2 && gesendet(w, 1).stempel === 5, 'die Ablage versucht dieselbe Fassung von selbst noch einmal');
  w.antwort = () => { throw new Error('Stick abgezogen'); };
  await w.vor(WIEDER);
  check(w.anfragen.length === 3 && letzter(w) === 'fehler', 'auch ein Netzfehler wirft nicht, sondern meldet');
  // inzwischen eine neuere Fassung: sie ersetzt die gescheiterte
  w.ablage.nimm({ art: 'schreibe', id: 'abcd1234', stempel: 6, text: huelle('abcd1234', 6) });
  w.antwort = () => ({ ok: true });
  await w.vor(WIEDER);
  check(gesendet(w, w.anfragen.length - 1).stempel === 6 && letzter(w) === 'gesichert' && !w.ablage.fehler && !w.ablage.offen, 'geht es wieder, liegt die jüngste Fassung auf dem Stick');
  const n = w.anfragen.length;
  await w.vor(TAKT * 2);
  check(w.anfragen.length === n && w.timer.length === 0, 'danach wird nichts doppelt geschrieben');

  // gescheitertes Entfernen wird wiederholt (die Tafel käme sonst beim nächsten Start zurück)
  w.ablage.orte.set('weg0000001', dateiPfad('weg0000001'));
  w.antwort = () => ({ ok: false, status: 400 });
  w.ablage.nimm({ art: 'schreibe', id: 'weg0000001', stempel: 9, text: huelle('weg0000001', 9, { entfernt: true }) });
  await w.vor(RUHE);
  w.antwort = () => ({ ok: true });
  await w.vor(WIEDER);
  const le = w.anfragen[w.anfragen.length - 1];
  check(le.methode === 'DELETE' && le.pfad.includes('weg0000001') && !w.ablage.offen, 'Entfernen wird nachgeholt');

  // Schreiben scheitert, dann wird die Tafel endgültig gelöscht: auf dem Stick darf keine alte Fassung bleiben
  w.antwort = () => ({ ok: false, status: 400 });
  w.ablage.nimm({ art: 'schreibe', id: 'kurz000001', stempel: 3, text: huelle('kurz000001', 3) });
  await w.vor(RUHE);
  w.ablage.nimm({ art: 'schreibe', id: 'kurz000001', stempel: 4, text: huelle('kurz000001', 4, { entfernt: true }) });
  w.antwort = () => ({ ok: true });
  await w.vor(WIEDER);
  await w.vor(WIEDER);
  const lk = w.anfragen[w.anfragen.length - 1];
  check(lk.methode === 'DELETE' && lk.pfad.includes('kurz000001') && !w.ablage.offen, 'nach Schreibfehler und Löschen wird entfernt, nicht die alte Fassung geschrieben');

  // Fehler, während eine neuere Fassung wartet: die neuere bleibt vorn
  const v = welt();
  v.halte = true;
  v.ablage.nimm({ art: 'schreibe', id: 'abcd1234', stempel: 1, text: huelle('abcd1234', 1) });
  await v.vor(RUHE);
  v.ablage.nimm({ art: 'schreibe', id: 'abcd1234', stempel: 2, text: huelle('abcd1234', 2) });
  v.antwort = () => ({ ok: false, status: 400 });
  v.halte = false;
  const o = v.offen; v.offen = []; for (const f of o) f();
  await v.ablage.kette;
  v.antwort = () => ({ ok: true });
  await v.vor(TAKT);
  check(gesendet(v, v.anfragen.length - 1).stempel === 2 && !v.ablage.offen, 'scheitert die ältere, wird die neuere geschrieben, nicht die ältere');
}

section('Schulstick: Laden beim Start');
{
  const alt = 'Ablage/_Abgleich/geotafel/tafeln';
  const neu = 'Ablage/Geotafel';
  const dateien = {
    [`${neu}/Kräfte (aaaa1111).geotafel`]: huelle('aaaa1111', 3),
    [`${neu}/Kräfte alt (aaaa1111).geotafel`]: huelle('aaaa1111', 2),          // Rest eines unterbrochenen Umbenennens
    [`${neu}/Papierkorb/Weg (cccc3333).geotafel`]: huelle('cccc3333', 5, { geloescht: 5 }),
    [`${neu}/fehlt (bbbb2222).geotafel`]: huelle('bbbb2222', 4),
    [`${neu}/Notiz.txt`]: 'x',
    [`${neu}/Fremd.geotafel`]: '{"format":3,"seiten":[]}',                      // von Hand abgelegte Tafel-Datei ohne Hülle
    [`${neu}/Kopie v1.geotafel`]: '{"app":"geotafel","format":1,"id":"handkopie01","seiten":[]}',   // gewöhnliche Tafel-Dateien
    [`${neu}/Kopie v2.geotafel`]: '{"app":"geotafel","format":1,"id":"handkopie01","seiten":[]}',   // tragen auch eine Kennung
    [`${alt}/dddd4444.json`]: huelle('dddd4444', 6),                             // noch im unsichtbaren Ordner
    [`${alt}/aaaa1111.json`]: huelle('aaaa1111', 1),
  };
  const anfragen = [];
  const hole = async (pfad) => {
    anfragen.push(pfad);
    const p = decodeURIComponent(pfad.split('pfad=')[1] || '');
    if (pfad.startsWith('_stick/liste')) return { ok: true, json: async () => Object.keys(dateien).filter((d) => d.startsWith(p + '/')).map((d) => [d, dateien[d].length, 1]) };
    if (p.includes('bbbb2222')) return { ok: false, status: 404 };
    return { ok: true, text: async () => dateien[p] };
  };
  const genommen = [];
  const erg = await ladeVomStick(hole, [neu, alt], async (text, pfad) => { genommen.push(JSON.parse(text).id); return 'uebernommen'; });
  check(anfragen[0] === '_stick/liste?pfad=' + encodeURIComponent(neu), 'liest zuerst den sichtbaren Ordner');
  check(erg.orte.get('aaaa1111') === `${neu}/Kräfte (aaaa1111).geotafel`, 'bei doppelten Dateien gilt die jüngste Fassung');
  check(erg.reste.length === 2 && erg.reste.includes(`${neu}/Kräfte alt (aaaa1111).geotafel`) && erg.reste.includes(`${alt}/aaaa1111.json`), 'ältere Doppel werden zum Entfernen gemeldet');
  check(erg.orte.get('cccc3333') === `${neu}/Papierkorb/Weg (cccc3333).geotafel`, 'der Papierkorb-Unterordner wird mitgelesen');
  check(erg.orte.get('dddd4444') === `${alt}/dddd4444.json` && JSON.parse(erg.texte.get('dddd4444')).stempel === 6, 'Tafeln aus dem unsichtbaren Ordner kommen mit (zum Umziehen)');
  check(!erg.orte.has('bbbb2222') && erg.orte.size === 3, 'unlesbare, fremde und Dateien ohne Hülle bleiben unberührt');
  check(!erg.orte.has('handkopie01') && !erg.reste.some((p) => p.includes('Kopie')), 'von Hand abgelegte Tafel-Dateien (auch doppelte) werden weder umbenannt noch entfernt');
  check(istHuelle(JSON.parse(huelle('aaaa1111', 3))) && !istHuelle({ app: 'geotafel', format: 1, id: 'handkopie01', seiten: [] }) && !istHuelle({ abgleich: 1, id: 'aaaa1111', stempel: 0, tafel: {} }) && !istHuelle(null), 'Hülle: Fassung, Kennung, Stempel und Tafel (oder Marke „entfernt“)');
  check(erg.gelesen === true, 'meldet, dass sich alle Ordner listen ließen');
  check(erg.geladen === genommen.length && genommen.includes('dddd4444'), 'zählt, was übernommen wurde');
  const leer = await ladeVomStick(async () => ({ ok: false }), [neu], async () => 'uebernommen');
  check(leer.geladen === 0 && leer.orte.size === 0 && leer.gelesen === false, 'ohne Liste: nichts, kein Fehler – und als nicht gelesen gemeldet');
  const bekannt = await ladeVomStick(async (p) => (p.startsWith('_stick/liste') ? { ok: true, json: async () => [[`${neu}/A (aaaa1111).geotafel`, 1, 1]] } : { ok: true, text: async () => huelle('aaaa1111', 1) }), [neu], async () => 'gleich');
  check(bekannt.geladen === 0 && bekannt.orte.size === 1, 'schon bekannte Tafeln zählen nicht als geladen, ihr Ort wird aber gemerkt');
}

section('Schulstick: Datei aus dem Tafel-Ordner als Tafel-Datei öffnen');
{
  const format = await import('../js/modell/format.js');
  const { neuesDokument } = await import('../js/modell/dokument.js');
  const dok = neuesDokument();
  dok.titel = 'Kräfte';
  const text = baueHuelle({ id: 'abcd1234', stempel: 5, titel: 'Kräfte', geaendert: 5 }, format.alsDatei(dok));
  let gelesen = null;
  try { gelesen = format.ausDatei(text); } catch (e) { gelesen = null; }
  check(!!gelesen && gelesen.titel === 'Kräfte' && gelesen.seiten.length === 1, '„Tafel-Datei öffnen“ liest auch eine Datei aus dem Ordner des Sticks (Hülle)');
  let fremd = false;
  try { format.ausDatei('{"abgleich":1,"id":"abcd1234","stempel":5,"entfernt":true}'); } catch (e) { fremd = true; }
  check(fremd, 'eine Hülle ohne Tafel bleibt ein Fehler');
}

section('Schulstick: erst lesen, dann schreiben');
{
  const w = welt('Ablage/Geotafel');
  const gemerkt = [];
  w.ablage.merke = (orte) => gemerkt.push(Object.fromEntries(orte));
  w.ablage.halt = true;
  w.ablage.nimm({ art: 'schreibe', id: 'abcd1234', stempel: 1, text: baueHuelle({ id: 'abcd1234', stempel: 1, titel: 'A' }, '{}') });
  w.ablage.nimm({ art: 'schreibe', id: 'weg0000001', stempel: 1, text: baueHuelle({ id: 'weg0000001', stempel: 1, titel: 'W' }, '{}') });
  await w.vor(TAKT);
  await w.ablage.sofort();
  check(w.anfragen.length === 0 && w.ablage.offen, 'angehalten: es wird gesammelt, aber nichts geschrieben – auch nicht beim Verbergen');
  w.ablage.verwirf('weg0000001');                       // der Besitzer hat diese Datei gelöscht
  w.ablage.weiter();
  await w.vor(RUHE);
  check(w.anfragen.length === 1 && w.anfragen[0].pfad.includes('abcd1234') && !w.ablage.offen, 'danach geht nur hinaus, was noch gilt');
  check(gemerkt.length >= 1 && gemerkt[gemerkt.length - 1].abcd1234 === 'Ablage/Geotafel/A (abcd1234).geotafel' && !('weg0000001' in gemerkt[gemerkt.length - 1]), 'bestätigte Orte werden festgehalten');
}

if (allein) report();
