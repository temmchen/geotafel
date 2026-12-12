// verlauf.js – Rückgängig/Wiederholen: je Seite ein eigener Stapel (mindestens 200 Schritte), dazu ein Stapel '*'
// für die Seitenliste. Rückgängig auf einer Seite nimmt den jüngeren Schritt aus dem Seiten- und dem '*'-Stapel.
import { anwenden, verlaufSeite } from './operationen.js';

export class Verlauf {
  constructor(dok, tiefe = 200) {
    this.dok = dok;
    this.tiefe = Math.max(200, tiefe);
    this.stapel = new Map();   // Seite → { rueck: [], vor: [] }
    this.nr = 0;
    this.raeumeAb = 32;        // ab so vielen Stapeln wird aufgeräumt (wächst mit, wenn nichts zu räumen war)
  }

  /// Verwirft die Stapel von Seiten, die niemand mehr erreicht: nicht mehr im Dokument, nicht im Papierkorb und von
  /// keinem Schritt der Seitenliste ('*') wiederherstellbar. Sonst wüchse der Speicher in einer langen Stunde mit
  /// jeder angelegten und wieder gelöschten Seite.
  _raeume() {
    const lebt = new Set(this.dok.seiten.map((q) => q.id));
    for (const e of (this.dok.papierkorb || [])) lebt.add(e.seite.id);
    const sammle = (op) => {
      if (op.art === 'gruppe') op.ops.forEach(sammle);
      else if (op.art === 'seite_neu') lebt.add(op.seiteObj.id);
    };
    const alle = this.stapel.get('*');
    if (alle) for (const e of alle.rueck.concat(alle.vor)) sammle(e.op);
    for (const id of [...this.stapel.keys()]) if (id !== '*' && !lebt.has(id)) this.stapel.delete(id);
    this.raeumeAb = this.stapel.size + 16;
  }

  _stapel(seite) {
    let s = this.stapel.get(seite);
    if (!s) { s = { rueck: [], vor: [] }; this.stapel.set(seite, s); }
    return s;
  }

  /// führt eine Operation aus und merkt sich die Umkehrung; liefert die Umkehr-Operation.
  /// kette: Operationen mit derselben Kennung direkt nacheinander (z. B. ein Radierzug) bilden einen Schritt.
  ausfuehren(op, kette = null) {
    const umkehr = anwenden(this.dok, op);
    const s = this._stapel(verlaufSeite(op));
    const oben = s.rueck[s.rueck.length - 1];
    if (kette && oben && oben.kette === kette && oben.nr === this.nr) {
      oben.op = { art: 'gruppe', ops: [umkehr, ...(oben.op.art === 'gruppe' && oben.verkettet ? oben.op.ops : [oben.op])] };
      oben.verkettet = true;
      s.vor.length = 0;
      return umkehr;
    }
    s.rueck.push({ nr: ++this.nr, op: umkehr, kette });
    if (s.rueck.length > this.tiefe) s.rueck.shift();
    s.vor.length = 0;
    if (this.stapel.size > this.raeumeAb) this._raeume();
    return umkehr;
  }

  /// führt eine Operation aus, ohne sie in den Verlauf zu legen (z. B. empfangene Änderungen eines anderen Geräts)
  ausfuehrenOhneVerlauf(op) {
    return anwenden(this.dok, op);
  }

  _juengster(seite, feld) {
    const a = this._stapel(seite)[feld];
    const b = this._stapel('*')[feld];
    const ea = a[a.length - 1], eb = b[b.length - 1];
    if (!ea && !eb) return null;
    // Rückgängig nimmt den jüngsten Schritt, Wiederholen den zuletzt zurückgenommenen (kleinste Nummer)
    const erster = feld === 'rueck' ? (ea && eb && ea.nr > eb.nr) : (ea && eb && ea.nr < eb.nr);
    if (!eb || erster) return { stapel: this._stapel(seite) };
    return { stapel: this._stapel('*') };
  }

  kannRueck(seite) { return !!this._juengster(seite, 'rueck'); }
  kannVor(seite) { return !!this._juengster(seite, 'vor'); }

  /// macht den jüngsten Schritt der Seite rückgängig; liefert die dabei ausgeführte Operation oder null
  rueckgaengig(seite) {
    const j = this._juengster(seite, 'rueck');
    if (!j) return null;
    const e = j.stapel.rueck.pop();
    const umkehr = anwenden(this.dok, e.op);
    j.stapel.vor.push({ nr: e.nr, op: umkehr });
    return e.op;
  }

  wiederholen(seite) {
    const j = this._juengster(seite, 'vor');
    if (!j) return null;
    const e = j.stapel.vor.pop();
    const umkehr = anwenden(this.dok, e.op);
    j.stapel.rueck.push({ nr: e.nr, op: umkehr });
    return e.op;
  }
}
