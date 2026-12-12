// sync.js – Abgleich der Dokumente zwischen Tafel und Handy (Abschnitt 7.5), rein und ohne DOM.
// Dasselbe Operationsformat wie Rückgängig/Wiederholen. Jede lokale Operation bekommt einen Eintrag
// { id, uhr, geraet, op } mit Lamport-Uhr; „jüngste Änderung gewinnt“ je Objekt: Jedes Objekt (Schlüssel `o:<id>`),
// jede Seite (`s:<id>`) und das Dokument (`d`) merkt sich die Version [uhr, geraet]; eine fremde Änderung wirkt nur,
// wenn ihre Version größer ist (erst uhr, dann geraet). Dadurch ist das Anwenden idempotent: Wiederholte oder
// doppelt zugestellte Einträge ändern nichts, gleichzeitige Änderungen enden auf beiden Seiten gleich.
// Die Versionen stehen in einer Tabelle neben dem Dokument (nicht im Dokument), damit Dateiformat und Rückgängig
// unberührt bleiben; unbekannte Objekte gelten als Version [0, ''] (älter als jede Änderung).
//
// Wiederverbinden: Die Tafel schickt eine Momentaufnahme (Dokument + Versionstabelle + Uhr). Das Handy übernimmt sie
// und wendet danach alle eigenen Einträge an, die in der Tabelle der Tafel noch nicht vorkommen (`ausstehend`) –
// keine Doppelungen, keine Verluste.

const PROTOKOLL_MAX = 1500;     // so viele eigene Einträge merkt sich ein Gerät für das Wiederverbinden

/// Version a größer als b? (uhr, dann Gerätekennung)
export function groesser(a, b) {
  if (!b) return true;
  if (a[0] !== b[0]) return a[0] > b[0];
  return a[1] > b[1];
}

/// einzelne Operationen einer (verschachtelten) Operation, in Ausführungsreihenfolge
export function flach(op, aus = []) {
  if (op.art === 'gruppe') for (const o of op.ops) flach(o, aus);
  else aus.push(op);
  return aus;
}

/// Schlüssel, unter denen eine einzelne Operation Versionen führt
export function schluesselVon(op) {
  switch (op.art) {
    case 'hinzufuegen': return ['o:' + op.objekt.id];
    case 'entfernen': case 'aendern': case 'ordnen': return ['o:' + op.id];
    case 'seite_neu': return ['s:' + op.seiteObj.id];
    case 'seite_entfernen': case 'seite_aendern': case 'seite_verschieben': return ['s:' + op.id];
    case 'dok_aendern': return ['d'];
    default: return [];
  }
}

/// Kennungen der Bilder, die eine Operation mitbringt (hinzugefügte Bilder, geänderte Quelle)
export function bildKennungenVon(op) {
  const aus = new Set();
  const objekt = (o) => {
    if (!o) return;
    if (o.typ === 'bild' && typeof o.quelle === 'string') aus.add(o.quelle);
    if (Array.isArray(o.objekte)) o.objekte.forEach(objekt);
  };
  for (const e of flach(op)) {
    if (e.art === 'hinzufuegen') objekt(e.objekt);
    else if (e.art === 'aendern' && e.felder && typeof e.felder.quelle === 'string') aus.add(e.felder.quelle);
    else if (e.art === 'seite_neu' && e.seiteObj) (e.seiteObj.objekte || []).forEach(objekt);
  }
  return Array.from(aus);
}

export class Sync {
  /// opt: { geraet, wende(op) (führt eine fremde Operation aus und wirft bei Fehlern), sende(nachricht) }
  constructor(opt) {
    this.geraet = opt.geraet;
    this.wende = opt.wende;
    this.sende = opt.sende || (() => {});
    this.uhr = 0;
    this.zaehler = 0;
    this.versionen = new Map();
    this.protokoll = [];
    this.angewandt = 0;      // Zahl der angewandten fremden Einzeloperationen (für Tests)
    this.verworfen = 0;      // Zahl der abgewiesenen oder fehlgeschlagenen Einzeloperationen
  }

  setzeGeraet(geraet) { this.geraet = geraet; }

  /// eigene Operation: Eintrag anlegen, Versionen setzen, senden
  lokal(op) {
    this.uhr++;
    const e = { id: this.geraet + '-' + (this.zaehler++), uhr: this.uhr, geraet: this.geraet, op };
    for (const el of flach(op)) for (const s of schluesselVon(el)) this.versionen.set(s, [e.uhr, e.geraet]);
    this.protokoll.push(e);
    if (this.protokoll.length > PROTOKOLL_MAX) this.protokoll.splice(0, this.protokoll.length - PROTOKOLL_MAX);
    this.sende({ typ: 'ops', ops: [e], uhr: this.uhr });
    return e;
  }

  /// Nachricht `ops` eines anderen Geräts; liefert die Zahl angewandter Einzeloperationen
  empfange(nachricht) {
    let n = 0;
    for (const e of nachricht.ops) n += this.eintrag(e);
    this.uhr = Math.max(this.uhr, nachricht.uhr || 0);
    return n;
  }

  /// wendet einen Eintrag an, soweit seine Version die der betroffenen Objekte übertrifft
  eintrag(e) {
    this.uhr = Math.max(this.uhr, e.uhr);
    const ver = [e.uhr, e.geraet];
    const ok = [];
    for (const el of flach(e.op)) {
      const ks = schluesselVon(el);
      if (ks.length && ks.every((s) => groesser(ver, this.versionen.get(s)))) ok.push(el);
      else this.verworfen++;
    }
    if (!ok.length) return 0;
    const getan = [];
    const versuche = (el) => {
      try { this.wende(el); getan.push(el); } catch (x) {
        // „entfernen“ eines unbekannten Objekts: nur die Version merken, damit ein älteres „hinzufuegen“ nicht gewinnt
        if (el.art === 'entfernen') getan.push(el);
        this.verworfen++;
      }
    };
    if (ok.length === 1) versuche(ok[0]);
    else {
      try { this.wende({ art: 'gruppe', ops: ok }); getan.push(...ok); } catch (x) { for (const el of ok) versuche(el); }
    }
    for (const el of getan) for (const s of schluesselVon(el)) this.versionen.set(s, ver);
    this.angewandt += getan.length;
    return getan.length;
  }

  /// Versionstabelle als einfaches Objekt (für die Momentaufnahme)
  versionenAlsObjekt() {
    const o = {};
    for (const [s, v] of this.versionen) o[s] = v;
    return o;
  }

  /// Momentaufnahme eines anderen Geräts übernehmen: Tabelle und Uhr; liefert die eigenen Einträge, die dort fehlen
  /// (der Aufrufer ersetzt vorher das Dokument, wendet sie danach mit `wiederhole` an und sendet sie erneut)
  uebernimmStand(versionen, uhr) {
    const fremd = new Map();
    for (const s of Object.keys(versionen || {})) {
      const v = versionen[s];
      if (Array.isArray(v) && Number.isFinite(v[0]) && typeof v[1] === 'string') fremd.set(s, [v[0], v[1]]);
    }
    this.versionen = fremd;
    this.uhr = Math.max(this.uhr, uhr || 0);
    const fehlt = this.protokoll.filter((e) => {
      const ver = [e.uhr, e.geraet];
      return flach(e.op).some((el) => schluesselVon(el).some((s) => groesser(ver, fremd.get(s))));
    });
    this.protokoll = fehlt.slice();      // alles andere hat die Gegenseite sicher
    return fehlt;
  }

  /// wendet eigene, noch nicht bestätigte Einträge auf das neue Dokument an; liefert die Zahl angewandter Operationen
  wiederhole(liste) {
    let n = 0;
    for (const e of liste) n += this.eintrag(e);
    return n;
  }
}
