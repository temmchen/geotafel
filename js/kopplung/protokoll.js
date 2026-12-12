// protokoll.js – Nachrichten der Handy-Kopplung bauen und prüfen (rein, ohne DOM; Vertrag: docs/PROTOKOLL.md).
// Alles, was von einem anderen Gerät kommt, wird hier geprüft, bevor die App es anfasst: unbekannte oder fehlerhafte
// Nachrichten liefern null und werden verworfen.
//
// Erweiterungen des Vertrags (kompatibel, vom Server nie gelesen, weil verschlüsselt):
//   stueck   { id, nr, von, daten }   große Nachrichten in Stücken (Klartext-JSON in Teilen, je ≤ STUECK_ZEICHEN)
//   ansicht  darf zusätzlich `seite` (Index der Tafelseite) und `b`, `h` (sichtbarer Ausschnitt der Tafel in mm) tragen
//   stand    darf zusätzlich `versionen`, `bilder` und `notizen` tragen
//   Link     darf zusätzlich `f=1` tragen (Handy öffnet gleich die Freigabe der Tafel für das Konto)
import { b64Laenge } from './b64.js';

export const RAUM_LAENGE = b64Laenge(16);       // 22
export const CODE_LAENGE = b64Laenge(16);       // 22
export const SCHLUESSEL_LAENGE = b64Laenge(32); // 43
export const MAX_NACHRICHT = 256 * 1024;        // Server: Größe einer WebSocket-Nachricht
export const STUECK_ZEICHEN = 90000;            // Klartext je Stück: bleibt auch verschlüsselt weit unter dem Limit
export const MAX_GESAMT = 24 * 1024 * 1024;     // größte zusammengesetzte Nachricht
export const FOTO_TEIL = 90000;                 // Zeichen base64url je Fototeil
export const FOTO_MAX_TEILE = 200;
export const MAX_GERAETE = 8;
export const BEFEHLE = ['seite_vor', 'seite_zurueck', 'rueckgaengig', 'wiederholen', 'werkzeug', 'zoom', 'einpassen',
  'vollbild', 'aufdecken', 'stoppuhr'];
export const FEHLER = ['eingabe', 'ursprung', 'einladung', 'code_ungueltig', 'code_abgelaufen', 'code_benutzt',
  'raum_unbekannt', 'token', 'zu_gross', 'zu_viele', 'passkey'];
/// Schließcodes, nach denen nicht neu verbunden wird
export const ENDE_CODES = [4401, 4403, 4408, 4410, 4413];

const B64 = /^[A-Za-z0-9_-]+$/;
const istB64 = (s, n) => typeof s === 'string' && s.length === n && B64.test(s);
const istText = (s, max = 200) => typeof s === 'string' && s.length > 0 && s.length <= max;
const istZahl = (v) => typeof v === 'number' && Number.isFinite(v);
const istGanz = (v, min = 0, max = 1e9) => Number.isInteger(v) && v >= min && v <= max;
const istObjekt = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

// MARK: Link

/// QR-Link: Daten nur im Fragment, nie in der Query
export function baueLink(basis, raum, code, schluessel, freigabe = false) {
  return `${basis}?handy=1#r=${raum}&t=${code}&k=${schluessel}${freigabe ? '&f=1' : ''}`;
}

/// liest das Fragment (#r=…&t=…&k=…); null, wenn etwas fehlt oder unpassend aussieht
export function leseFragment(hash) {
  const h = String(hash || '').replace(/^#/, '');
  if (!h) return null;
  const f = {};
  for (const teil of h.split('&')) {
    const i = teil.indexOf('=');
    if (i > 0) f[teil.slice(0, i)] = teil.slice(i + 1);
  }
  if (!istB64(f.r, RAUM_LAENGE) || !istB64(f.k, SCHLUESSEL_LAENGE)) return null;
  const aus = { raum: f.r, schluessel: f.k, freigabe: f.f === '1' };
  if (f.t !== undefined) {
    if (!istB64(f.t, CODE_LAENGE)) return null;
    aus.code = f.t;
  }
  return aus;
}

// MARK: Vergleichszahl

/// zwei Bytes als Zahl mod 100, zweistellig („07“)
export function vergleichszahlAusBytes(bytes) {
  const z = ((bytes[0] << 8) | bytes[1]) % 100;
  return (z < 10 ? '0' : '') + z;
}

// MARK: Nutzdaten prüfen

function pruefeOp(op, tiefe = 0) {
  if (!istObjekt(op) || typeof op.art !== 'string' || tiefe > 4) return false;
  if (op.art === 'gruppe') return Array.isArray(op.ops) && op.ops.length <= 5000 && op.ops.every((o) => pruefeOp(o, tiefe + 1));
  if (['hinzufuegen', 'entfernen', 'aendern', 'ordnen'].includes(op.art)) return istText(op.seite, 64);
  return ['seite_neu', 'seite_entfernen', 'seite_aendern', 'seite_verschieben', 'dok_aendern'].includes(op.art);
}

const PRUEFER = {
  hallo: (n) => istText(n.name, 60) && (n.version === undefined || istText(n.version, 40)) && (n.uhr === undefined || istGanz(n.uhr)),
  stand: (n) => istGanz(n.seite, 0, 100000) && istGanz(n.uhr) && istObjekt(n.dok) &&
    (n.versionen === undefined || istObjekt(n.versionen)) && (n.bilder === undefined || istObjekt(n.bilder)) &&
    (n.notizen === undefined || istObjekt(n.notizen)),
  ops: (n) => Array.isArray(n.ops) && n.ops.length > 0 && n.ops.length <= 2000 && istGanz(n.uhr) &&
    n.ops.every((e) => istObjekt(e) && istText(e.id, 80) && istGanz(e.uhr) && istText(e.geraet, 20) && pruefeOp(e.op)) &&
    (n.bilder === undefined || istObjekt(n.bilder)),
  strich: (n) => istText(n.id, 80) && istText(n.seite, 64) && Array.isArray(n.punkte) && n.punkte.length <= 6000 &&
    n.punkte.every(istZahl) && (n.stil === undefined || istObjekt(n.stil)) && (n.fertig === undefined || typeof n.fertig === 'boolean') &&
    (n.abbruch === undefined || typeof n.abbruch === 'boolean'),
  befehl: (n) => BEFEHLE.includes(n.name) &&
    (n.name !== 'werkzeug' || istText(n.id, 40)) &&
    (n.name !== 'zoom' || (istZahl(n.f) && n.f > 0.05 && n.f < 20)) &&
    (n.name !== 'stoppuhr' || n.sekunden === undefined || (istZahl(n.sekunden) && n.sekunden >= 0 && n.sekunden <= 86400)),
  laser: (n) => n.aus === true || (istZahl(n.x) && istZahl(n.y) && Math.abs(n.x) < 1e7 && Math.abs(n.y) < 1e7),
  foto: (n) => istText(n.id, 80) && istGanz(n.teil, 0, FOTO_MAX_TEILE) && istGanz(n.von, 1, FOTO_MAX_TEILE) && n.teil < n.von &&
    typeof n.daten === 'string' && n.daten.length <= FOTO_TEIL * 2 && B64.test(n.daten) &&
    istGanz(n.breite, 1, 20000) && istGanz(n.hoehe, 1, 20000) && ['image/jpeg', 'image/png'].includes(n.mime),
  notiz: (n) => istText(n.seite, 64) && typeof n.text === 'string' && n.text.length <= 20000,
  ansicht: (n) => istZahl(n.x) && istZahl(n.y) && istZahl(n.z) && n.z > 0 && (n.seite === undefined || istGanz(n.seite, 0, 100000)) &&
    (n.b === undefined || (istZahl(n.b) && n.b > 0 && n.b < 1e7)) && (n.h === undefined || (istZahl(n.h) && n.h > 0 && n.h < 1e7)),
  stueck: (n) => istText(n.id, 80) && istGanz(n.nr, 0, 100000) && istGanz(n.von, 1, 100000) && n.nr < n.von &&
    typeof n.daten === 'string' && n.daten.length <= STUECK_ZEICHEN * 2,
};

/// liefert die Nachricht, wenn sie dem Vertrag entspricht, sonst null
export function pruefeNutz(n) {
  if (!istObjekt(n) || typeof n.typ !== 'string') return null;
  const p = PRUEFER[n.typ];
  return p && p(n) ? n : null;
}

// MARK: Schutz gegen erneut eingespielte Nachrichten

/// Jede verschlüsselte Nachricht trägt `zaehler: [Sitzung, Nummer]` im Klartext (Sitzung = Zufallskennung je Start
/// des Senders, Nummer streng steigend). Der Empfänger nimmt je Absender nur höhere Nummern derselben Sitzung an;
/// eine neue Sitzung des Absenders löst die alte ab, Nachrichten abgelöster Sitzungen werden verworfen.
export class Folge {
  constructor() { this.je = new Map(); }   // von → { sitzung, nr, alt: Set }

  /// true = annehmen, false = verwerfen (Wiederholung, alte Sitzung oder ungültig)
  nimm(von, z) {
    if (!Array.isArray(z) || z.length !== 2 || typeof z[0] !== 'string' || !z[0] || !Number.isInteger(z[1]) || z[1] < 1) return false;
    const [sitzung, nr] = z;
    let e = this.je.get(von);
    if (!e) { this.je.set(von, { sitzung, nr, alt: new Set() }); return true; }
    if (sitzung === e.sitzung) {
      if (nr <= e.nr) return false;
      e.nr = nr;
      return true;
    }
    if (e.alt.has(sitzung)) return false;
    e.alt.add(e.sitzung);
    e.sitzung = sitzung;
    e.nr = nr;
    return true;
  }
}

// MARK: große Nachrichten in Stücken

/// zerlegt einen Klartext in Stücke; bis STUECK_ZEICHEN passt er in ein Stück (dann null)
export function zerlege(text, id, max = STUECK_ZEICHEN) {
  if (text.length <= max) return null;
  const von = Math.ceil(text.length / max);
  const aus = [];
  for (let i = 0; i < von; i++) aus.push({ typ: 'stueck', id, nr: i, von, daten: text.slice(i * max, (i + 1) * max) });
  return aus;
}

/// setzt Stücke je Absender wieder zusammen
export class Sammler {
  constructor() { this.offen = new Map(); }

  /// liefert den vollständigen Klartext, sobald alle Stücke da sind, sonst null
  nimm(von, s) {
    const schluessel = von + '/' + s.id;
    let e = this.offen.get(schluessel);
    if (!e || e.von !== s.von) {
      if (this.offen.size > 8) this.offen.delete(this.offen.keys().next().value);
      e = { von: s.von, teile: new Array(s.von), n: 0, groesse: 0 };
      this.offen.set(schluessel, e);
    }
    if (e.teile[s.nr] === undefined) { e.teile[s.nr] = s.daten; e.n++; e.groesse += s.daten.length; }
    if (e.groesse > MAX_GESAMT) { this.offen.delete(schluessel); return null; }
    if (e.n < e.von) return null;
    this.offen.delete(schluessel);
    return e.teile.join('');
  }

  vergiss() { this.offen.clear(); }
}

/// Sprachschlüssel zu einer Fehlerkennung des Servers
export function fehlerSchluessel(kennung) {
  return 'kopplung.fehler.' + (FEHLER.includes(kennung) ? kennung : 'unbekannt');
}
