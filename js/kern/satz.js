// satz.js – „Sätze“: Objekte, die zusammen aus einer Schaltung oder Vorlage entstanden sind (rein, ohne DOM).
// Jedes Objekt eines Satzes trägt das Feld `satz` (gemeinsame Kennung); einige Kopfobjekte (Legende, erster
// Rechenweg-Block, Ergebnisblock) tragen zusätzlich `satzDef`, die Beschreibung zum Neuberechnen:
//   { art: 'schaltung', ausdruck, bauteile, f, quelle, bezug, rechenweg: Wahrheitswert }
//   { art: 'vorlage', vorlage: <Kennung der Zeiger-Vorlage>, werte: { Feld: Wert } }
// Doppeltipp auf einen Block des Satzes öffnet die Eingabe mit diesen Werten; „Übernehmen“ ersetzt den Satz in EINER
// Operation. Es sind normale Objekte: Zeiger bleiben mit dem Zeigerwerkzeug bearbeitbar.
//   markiereSatz(objekte, def) → Kennung (setzt satz und satzDef)
//   satzObjekte(seite, kennung), satzDefVon(seite, kennung), satzKennungBei(objekt)
//   ersetzeOps(seite, kennung, objekte, massstaebe) → eine Operation (Gruppe) oder null
//   verschiebeObjekt(o, dx, dy), grenzenVon(objekte) → [x0, y0, x1, y1]
import { neueId, klon, gesamtGrenzen } from '../modell/objekte.js';
import { mitMassstaeben } from '../modell/typen-zeiger.js';

const KOEPFE = ['zeigerlegende', 'zeigertext', 'formel'];

/// verschiebt ein Objekt (Ursprung, Mitte, Ecke oder Anfang/Ende)
export function verschiebeObjekt(o, dx, dy) {
  if (o.ursprung) o.ursprung = [o.ursprung[0] + dx, o.ursprung[1] + dy];
  if (o.mitte) o.mitte = [o.mitte[0] + dx, o.mitte[1] + dy];
  if (typeof o.x === 'number') { o.x += dx; o.y += dy; }
  if (o.von) { o.von = [o.von[0] + dx, o.von[1] + dy]; o.bis = [o.bis[0] + dx, o.bis[1] + dy]; }
  return o;
}

export function grenzenVon(objekte) {
  return gesamtGrenzen(objekte);
}

/// setzt die Kennung und die Beschreibung; liefert die Kennung
export function markiereSatz(objekte, def) {
  const kennung = neueId();
  for (const o of objekte) o.satz = kennung;
  const gesetzt = new Set();
  for (const o of objekte) {
    if (KOEPFE.includes(o.typ) && !gesetzt.has(o.typ)) {
      o.satzDef = klon(def);
      gesetzt.add(o.typ);
    }
  }
  return kennung;
}

export const satzObjekte = (seite, kennung) => seite.objekte.filter((o) => o.satz === kennung);

export function satzDefVon(seite, kennung) {
  const o = seite.objekte.find((x) => x.satz === kennung && x.satzDef);
  return o ? klon(o.satzDef) : null;
}

/// Operation: entfernt den alten Satz und fügt die neuen Objekte ein; die linke obere Ecke bleibt an derselben Stelle.
/// massstaebe (neue Einträge) werden in die Maßstäbe der Seite übernommen. null, wenn der Satz fehlt.
export function ersetzeOps(seite, kennung, objekte, massstaebe) {
  const alt = satzObjekte(seite, kennung);
  if (!alt.length) return null;
  const neu = { ...(seite.massstaebe || {}), ...(massstaebe || {}) };
  const ga = mitMassstaeben(seite.massstaebe || {}, () => gesamtGrenzen(alt));
  const gn = mitMassstaeben(neu, () => gesamtGrenzen(objekte));
  if (ga && gn) for (const o of objekte) verschiebeObjekt(o, ga[0] - gn[0], ga[1] - gn[1]);
  for (const o of objekte) o.satz = kennung;
  const ops = alt.map((o) => ({ art: 'entfernen', seite: seite.id, id: o.id }));
  if (massstaebe) ops.push({ art: 'seite_aendern', id: seite.id, felder: { massstaebe: neu } });
  for (const o of objekte) ops.push({ art: 'hinzufuegen', seite: seite.id, objekt: o });
  return { art: 'gruppe', ops };
}
