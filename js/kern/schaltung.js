// schaltung.js – Rechenkern „Schaltung eingeben“ (rein, ohne DOM, mit JavaScriptCore testbar): Wechselstrom-Schaltungen
// aus R, L und C in Reihe und parallel, komplexe Rechnung (Impedanzen, Strom, Teilspannungen, Zweigströme, Leistungen)
// und der Plan der Zeigerdiagramme. Winkel im Modell in Grad (Eingabe) bzw. Bogenmaß (Komplex), Effektivwerte.
//
// Ausdruck: Bauteile R…, L…, C… (Name = Buchstabe + beliebig Ziffern/Buchstaben, z. B. R1, L2, Cp), Reihe „+“ (auch
// „—“, „–“, „-“, „−“), parallel „||“ (auch „|“, „∥“), Klammern. Parallel bindet stärker als Reihe:
// `R1 + L1 || C1` = `R1 + (L1 || C1)`. Gleichartige Verschachtelung wird zusammengefasst.
//
// Öffentliche Schnittstelle:
//   liesAusdruck(text)            → { baum } | { fehler, werte, pos }       Baum: { art: 'bauteil', name, typ }
//                                   | { art: 'reihe' | 'parallel', kinder }, jedes Knoten mit id, ausdruck
//   baumText(baum)                → Ausdruck als Text (Klammern bei gemischter Verschachtelung)
//   bauteileVon(baum)             → Liste der Blätter in Reihenfolge des Ausdrucks
//   fuegeHinzu(text, typ, modus)  → neuer Ausdruck; modus 'reihe' | 'parallelAlles' | 'parallelLetztes'
//   entferneLetztes(text)         → Ausdruck ohne das letzte Bauteil
//   rechne(def)                   → Ergebnis (siehe unten) | { fehler, werte }
//   diagrammPlan(erg, bezug)      → { psi, diagramme: [{ id, titel, zeiger, phase }] }
//   nameLatex(name), zeigerName(praefix, knoten)
//
// def = { ausdruck, bauteile: { <Name>: { wert, einheit } }, f (Hz), quelle: { art: 'spannung' | 'strom', betrag,
//         winkel (Grad) } }
//   einheit: R 'Ω' | 'kΩ' | 'mΩ'; L 'H' | 'mH' | 'µH' | 'Ω' (= X_L); C 'F' | 'mF' | 'µF' | 'nF' | 'pF' | 'Ω' (= X_C)
// Ergebnis: { baum, knoten: Map id → { …Knoten, z, u, i, s, y? }, wurzel, Z, U, I (Komplex), phi (Bogenmaß, φ = φ_u − φ_i
//   = arg Z), S (Komplex), P, Q, Sb, cosPhi, art: 'induktiv' | 'kapazitiv' | 'ohmsch', omega, f, resonanz, f0,
//   proben: [{ art: 'masche' | 'knoten', knoten, summe, soll, abweichung }], quelle }
import { Komplex, GRAD, normRad } from './komplex.js';

export const TYPEN = ['R', 'L', 'C'];
export const EINHEITEN = { R: ['Ω', 'kΩ', 'mΩ'], L: ['H', 'mH', 'µH', 'Ω'], C: ['F', 'mF', 'µF', 'nF', 'pF', 'Ω'] };
export const STANDARD_EINHEIT = { R: 'Ω', L: 'H', C: 'µF' };
export const STANDARD_WERT = { R: 100, L: 0.5, C: 20 };
const FAKTOR = { 'Ω': 1, 'kΩ': 1e3, 'mΩ': 1e-3, H: 1, mH: 1e-3, 'µH': 1e-6, F: 1, mF: 1e-3, 'µF': 1e-6, nF: 1e-9, pF: 1e-12 };
const REIHE_ZEICHEN = new Set(['+', '—', '–', '-', '−']);
const PARALLEL_ZEICHEN = new Set(['∥', '‖']);
const EPS = 1e-9;

// ---------- Ausdruck lesen ----------

const fehler = (schluessel, werte = [], pos = 0) => ({ fehler: schluessel, werte, pos });
const istBuchstabe = (c) => /[A-Za-z]/.test(c);
const istNamenszeichen = (c) => /[A-Za-z0-9_]/.test(c);

function zerlegeAusdruck(text) {
  const s = String(text || '');
  const tok = [];
  for (let i = 0; i < s.length;) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '(' || c === ')') { tok.push({ art: c, pos: i }); i++; continue; }
    if (REIHE_ZEICHEN.has(c)) { tok.push({ art: 'reihe', pos: i }); i++; continue; }
    if (PARALLEL_ZEICHEN.has(c)) { tok.push({ art: 'parallel', pos: i }); i++; continue; }
    if (c === '|') { tok.push({ art: 'parallel', pos: i }); i += s[i + 1] === '|' ? 2 : 1; continue; }
    if (istBuchstabe(c)) {
      let j = i + 1;
      while (j < s.length && istNamenszeichen(s[j])) j++;
      tok.push({ art: 'name', text: s.slice(i, j), pos: i });
      i = j;
      continue;
    }
    return fehler('schaltung.fehler.zeichen', [c], i);
  }
  return { tok };
}

/// Name wie angezeigt: erster Buchstabe groß, ohne Unterstrich (R_1 → R1)
export function normName(roh) {
  const n = String(roh).replace(/_/g, '');
  return n[0].toUpperCase() + n.slice(1);
}

/// liest einen Ausdruck; liefert { baum } mit Kennungen oder einen Fehler
export function liesAusdruck(text) {
  const z = zerlegeAusdruck(text);
  if (z.fehler) return z;
  const tok = z.tok;
  if (!tok.length) return fehler('schaltung.fehler.leer');
  let p = 0;
  let tiefe = 0;
  const namen = new Set();
  const gruppe = (art, kinder) => {
    const flach = [];
    for (const k of kinder) {
      if (k.art === art) flach.push(...k.kinder);
      else flach.push(k);
    }
    return flach.length === 1 ? flach[0] : { art, kinder: flach };
  };
  function faktor() {
    const t = tok[p];
    if (!t) return fehler('schaltung.fehler.operand', [], 0);
    if (t.art === 'name') {
      const name = normName(t.text);
      const typ = name[0];
      if (!TYPEN.includes(typ)) return fehler('schaltung.fehler.bauteil', [t.text], t.pos);
      if (namen.has(name)) return fehler('schaltung.fehler.doppelt', [name], t.pos);
      namen.add(name);
      p++;
      return { art: 'bauteil', name, typ };
    }
    if (t.art === '(') {
      p++;
      tiefe++;
      const k = ausdruck();
      if (k.fehler) return k;
      if (!tok[p] || tok[p].art !== ')') return fehler('schaltung.fehler.klammerZu', [], t.pos);
      p++;
      tiefe--;
      return k;
    }
    return fehler('schaltung.fehler.operand', [], t.pos);
  }
  function term() {
    const f = [faktor()];
    if (f[0].fehler) return f[0];
    while (tok[p] && tok[p].art === 'parallel') {
      p++;
      const n = faktor();
      if (n.fehler) return n;
      f.push(n);
    }
    return f.length === 1 ? f[0] : gruppe('parallel', f);
  }
  function ausdruck() {
    const t = [term()];
    if (t[0].fehler) return t[0];
    while (tok[p] && tok[p].art === 'reihe') {
      p++;
      const n = term();
      if (n.fehler) return n;
      t.push(n);
    }
    return t.length === 1 ? t[0] : gruppe('reihe', t);
  }
  const baum = ausdruck();
  if (baum.fehler) return baum;
  if (p < tok.length) {
    return tok[p].art === ')' ? fehler('schaltung.fehler.klammerAuf', [], tok[p].pos) : fehler('schaltung.fehler.operator', [], tok[p].pos);
  }
  kennzeichne(baum);
  return { baum };
}

/// vergibt Kennungen: Wurzel 'ges', Reihenzweige S1, S2 …, Parallelzweige P1, P2 … (Vorordnung), Blätter = Name
function kennzeichne(baum) {
  let s = 0, par = 0;
  const lauf = (k, wurzel) => {
    if (k.art === 'bauteil') k.id = k.name;
    else k.id = wurzel ? 'ges' : (k.art === 'reihe' ? 'S' + (++s) : 'P' + (++par));
    k.name = k.art === 'bauteil' ? k.name : (wurzel ? '' : k.id);
    k.ausdruck = baumText(k);
    if (k.kinder) for (const c of k.kinder) lauf(c, false);
  };
  lauf(baum, true);
  return baum;
}

/// Ausdruck als Text; gemischte Verschachtelung steht in Klammern
export function baumText(k, wurzel = true) {
  if (k.art === 'bauteil') return k.name;
  const zeichen = k.art === 'reihe' ? ' + ' : ' || ';
  const s = k.kinder.map((c) => baumText(c, false)).join(zeichen);
  return wurzel ? s : '(' + s + ')';
}

/// Blätter in Reihenfolge des Ausdrucks
export function bauteileVon(baum) {
  if (baum.art === 'bauteil') return [baum];
  return baum.kinder.flatMap(bauteileVon);
}

/// alle Knoten (Vorordnung)
export function knotenListe(baum) {
  return [baum, ...(baum.kinder ? baum.kinder.flatMap(knotenListe) : [])];
}

/// Name für ein neues Bauteil der Art typ (R1, R2 …), der noch nicht vorkommt
export function neuerName(baum, typ) {
  const belegt = new Set(baum ? bauteileVon(baum).map((b) => b.name) : []);
  for (let i = 1; i < 1000; i++) if (!belegt.has(typ + i)) return typ + i;
  return typ + '1';
}

// Bearbeiten des Ausdrucks mit Knöpfen (ohne Ausdruckssprache)
const blatt = (name) => ({ art: 'bauteil', name, typ: name[0] });
const mit = (art, kinder) => {
  const flach = [];
  for (const k of kinder) (k.art === art ? flach.push(...k.kinder) : flach.push(k));
  return { art, kinder: flach };
};

/// hängt ein neues Bauteil an: 'reihe' hinter alles, 'parallelAlles' parallel zu allem, 'parallelLetztes' parallel
/// zum letzten Bauteil. Ist der alte Ausdruck leer oder fehlerhaft, entsteht ein Ausdruck aus dem Bauteil allein.
export function fuegeHinzu(text, typ, modus = 'reihe') {
  const r = String(text || '').trim() ? liesAusdruck(text) : { fehler: 'leer' };
  const neu = blatt(neuerName(r.baum, typ));
  if (r.fehler) return baumText(neu);
  const baum = r.baum;
  let ergebnis;
  if (modus === 'parallelAlles') ergebnis = mit('parallel', [baum, neu]);
  else if (modus === 'parallelLetztes' && baum.art !== 'bauteil') ergebnis = ersetzeLetztes(baum, (b) => mit('parallel', [b, neu]));
  else if (modus === 'parallelLetztes') ergebnis = mit('parallel', [baum, neu]);
  else ergebnis = mit('reihe', [baum, neu]);
  return baumText(ergebnis);
}

function ersetzeLetztes(baum, fn) {
  if (baum.art === 'bauteil') return fn(baum);
  const kinder = baum.kinder.slice();
  const l = kinder.length - 1;
  const ersatz = ersetzeLetztes(kinder[l], fn);
  // ein Parallelzweig im Parallelzweig verschmilzt
  if (baum.art === ersatz.art && ersatz.kinder) kinder.splice(l, 1, ...ersatz.kinder);
  else kinder[l] = ersatz;
  return { art: baum.art, kinder };
}

/// Ausdruck ohne das letzte Bauteil ('' wenn nur eines da war oder der Ausdruck nicht lesbar ist)
export function entferneLetztes(text) {
  const r = liesAusdruck(text);
  if (r.fehler || r.baum.art === 'bauteil') return '';
  const lauf = (k) => {
    if (k.art === 'bauteil') return null;
    const kinder = k.kinder.slice();
    const l = kinder.length - 1;
    const ersatz = lauf(kinder[l]);
    if (ersatz === null) kinder.pop(); else kinder[l] = ersatz;
    if (kinder.length === 1) return kinder[0];
    return { art: k.art, kinder };
  };
  const neu = lauf(r.baum);
  return neu ? baumText(neu) : '';
}

// ---------- Namen ----------

/// LaTeX-Name eines Bauteils: R1 → R_{1}, Rv → R_{\mathrm{v}}
export function nameLatex(name) {
  const rest = name.slice(1);
  if (!rest) return name;
  return `${name[0]}_{${/^[0-9]+$/.test(rest) ? rest : `\\mathrm{${rest}}`}}`;
}

/// Name eines Zeigers: praefix 'U' | 'I', Knoten → U, U_R1, U_S1
export function zeigerName(praefix, knoten) {
  return knoten.id === 'ges' ? praefix : `${praefix}_${knoten.id}`;
}

// ---------- Rechnen ----------

const zahlOk = (v) => typeof v === 'number' && Number.isFinite(v);
const absWert = (z) => Math.max(Math.abs(z.re), Math.abs(z.im));

/// Blindwiderstand bzw. Widerstand eines Bauteils in Ω; fehlende oder falsche Angaben → Fehler
function bauteilWerte(b, spec, omega) {
  if (!spec || spec.wert === '' || spec.wert === undefined || spec.wert === null) return fehler('schaltung.fehler.wert', [b.name]);
  const wert = Number(spec.wert);
  if (!zahlOk(wert)) return fehler('schaltung.fehler.zahl', [b.name]);
  if (!(wert > 0)) return fehler('schaltung.fehler.positiv', [b.name]);
  const einheit = spec.einheit || STANDARD_EINHEIT[b.typ];
  if (!EINHEITEN[b.typ].includes(einheit)) return fehler('schaltung.fehler.einheit', [b.name]);
  const si = wert * FAKTOR[einheit];
  const r = { wert, einheit, si };
  if (b.typ === 'R') { r.R = si; r.z = new Komplex(si, 0); return r; }
  if (einheit === 'Ω') {
    r.X = si;
    r.gegeben = true;               // Blindwiderstand direkt gegeben
  } else {
    if (!(omega > 0)) return fehler('schaltung.fehler.frequenz', [b.name]);
    r.X = b.typ === 'L' ? omega * si : 1 / (omega * si);
  }
  r.z = b.typ === 'L' ? new Komplex(0, r.X) : new Komplex(0, -r.X);
  return r;
}

/// rechnet eine Schaltung; liefert das Ergebnis oder { fehler, werte }
export function rechne(def) {
  const p = liesAusdruck(def.ausdruck);
  if (p.fehler) return p;
  const baum = p.baum;
  const blaetter = bauteileVon(baum);
  const f = def.f === '' || def.f === undefined || def.f === null ? NaN : Number(def.f);
  const einheitVon = (b) => ((def.bauteile || {})[b.name] || {}).einheit || STANDARD_EINHEIT[b.typ];
  const braucheF = blaetter.some((b) => b.typ !== 'R' && einheitVon(b) !== 'Ω');
  if (braucheF && !(f > 0)) return fehler('schaltung.fehler.frequenzFehlt');
  const omega = f > 0 ? 2 * Math.PI * f : null;
  const werte = {};
  for (const b of blaetter) {
    const w = bauteilWerte(b, (def.bauteile || {})[b.name], omega);
    if (w.fehler) return w;
    werte[b.name] = w;
  }
  const q = def.quelle || {};
  const betrag = q.betrag === '' || q.betrag === undefined ? NaN : Number(q.betrag);
  if (!zahlOk(betrag)) return fehler('schaltung.fehler.quelle');
  if (!(betrag > 0)) return fehler('schaltung.fehler.quellePositiv');
  const winkel = q.winkel === '' || q.winkel === undefined || q.winkel === null ? 0 : Number(q.winkel);
  if (!zahlOk(winkel)) return fehler('schaltung.fehler.quelle');
  const quelle = { art: q.art === 'strom' ? 'strom' : 'spannung', betrag, winkel };

  const zGroesst = Math.max(...blaetter.map((b) => werte[b.name].z.betrag));
  const zKlein = EPS * zGroesst;
  const knoten = new Map();

  // von unten nach oben: komplexe Widerstände
  const unten = (k, eltern) => {
    const n = { ...k, eltern, kinder: k.kinder ? [] : undefined };
    knoten.set(n.id, n);
    if (k.art === 'bauteil') {
      const w = werte[k.name];
      n.z = w.z;
      n.werte = w;
      n.y = new Komplex(1, 0).durch(n.z);
      return null;
    }
    for (const c of k.kinder) {
      const e = unten(c, n.id);
      if (e) return e;
      n.kinder.push(c.id);
    }
    const kz = n.kinder.map((id) => knoten.get(id).z);
    if (k.art === 'reihe') {
      n.z = Komplex.summe(kz);
      if (n.z.betrag < zKlein) n.z = new Komplex(0, 0);
      n.y = n.z.betrag === 0 ? null : new Komplex(1, 0).durch(n.z);
    } else {
      if (kz.some((z) => z.betrag < zKlein)) return fehler('schaltung.fehler.kurzschluss', [k.ausdruck]);
      const yk = kz.map((z) => new Komplex(1, 0).durch(z));
      n.yk = yk;
      const y = Komplex.summe(yk);
      if (y.betrag < EPS * Math.max(...yk.map((x) => x.betrag))) return fehler('schaltung.fehler.parallelResonanz', [k.ausdruck]);
      n.y = y;
      n.z = new Komplex(1, 0).durch(y);
    }
    return null;
  };
  const e = unten(baum, null);
  if (e) return e;
  const wurzel = knoten.get(baum.id);
  if (wurzel.z.betrag === 0) return fehler('schaltung.fehler.kurzschluss', [wurzel.ausdruck]);

  // von oben nach unten: Strom und Spannung
  const Z = wurzel.z;
  const gegeben = Komplex.polarGrad(betrag, winkel);
  const U = quelle.art === 'spannung' ? gegeben : gegeben.mal(Z);
  const I = quelle.art === 'spannung' ? gegeben.durch(Z) : gegeben;
  const verteile = (n, u, i) => {
    n.u = u;
    n.i = i;
    n.s = u.mal(i.konj());
    if (!n.kinder) return;
    for (const id of n.kinder) {
      const c = knoten.get(id);
      if (n.art === 'reihe') verteile(c, i.mal(c.z), i);
      else verteile(c, u, u.durch(c.z));
    }
  };
  verteile(wurzel, U, I);

  // Proben nach Kirchhoff für jeden zusammengesetzten Zweig
  const proben = [];
  for (const n of knoten.values()) {
    if (!n.kinder) continue;
    if (n.art === 'reihe') {
      const summe = Komplex.summe(n.kinder.map((id) => knoten.get(id).u));
      proben.push({ art: 'masche', knoten: n.id, summe, soll: n.u, abweichung: summe.minus(n.u).betrag / Math.max(n.u.betrag, 1e-300) });
    } else {
      const summe = Komplex.summe(n.kinder.map((id) => knoten.get(id).i));
      proben.push({ art: 'knoten', knoten: n.id, summe, soll: n.i, abweichung: summe.minus(n.i).betrag / Math.max(n.i.betrag, 1e-300) });
    }
  }

  const S = U.mal(I.konj());
  const phi = Z.winkel;
  const hatL = blaetter.some((b) => b.typ === 'L'), hatC = blaetter.some((b) => b.typ === 'C');
  const erg = {
    def, baum, knoten, wurzel, blaetter, Z, U, I, phi, S, P: S.re, Q: S.im, Sb: S.betrag,
    cosPhi: Math.cos(phi), omega, f: f > 0 ? f : null, quelle, proben,
    art: Math.abs(Z.im) <= 1e-6 * Z.betrag ? 'ohmsch' : (Z.im > 0 ? 'induktiv' : 'kapazitiv'),
    resonanz: hatL && hatC && Math.abs(Z.im) <= 1e-6 * Z.betrag,
    hatL, hatC,
  };
  // Resonanzfrequenz, wenn genau ein L und ein C (und sonst nur R) einfach in Reihe bzw. parallel liegen
  const Ls = blaetter.filter((b) => b.typ === 'L'), Cs = blaetter.filter((b) => b.typ === 'C');
  if (Ls.length === 1 && Cs.length === 1 && (baum.art === 'reihe' || baum.art === 'parallel') && baum.kinder.every((c) => c.art === 'bauteil')) {
    const wl = werte[Ls[0].name], wc = werte[Cs[0].name];
    const om = omega || null;
    const L = wl.gegeben ? (om ? wl.X / om : null) : wl.si;
    const C = wc.gegeben ? (om ? 1 / (om * wc.X) : null) : wc.si;
    if (L && C) { erg.L = L; erg.C = C; erg.f0 = 1 / (2 * Math.PI * Math.sqrt(L * C)); }
  }
  return erg;
}

// ---------- Plan der Zeigerdiagramme ----------

const grad = (z, psi) => normRad(z.winkel + psi) / GRAD;

/// Diagramme: eines je zusammengesetzten Zweig (Wurzel zuerst, dann Vorordnung); bezug: 'auto' (Reihe: Strom
/// waagerecht, parallel: Spannung waagerecht, einzelnes Bauteil: Strom), 'spannung', 'strom', 'quelle'.
/// Zeiger: { name, groesse, betrag, grad, an?: Index in der Liste, anzeige? }; phase: [Index U, Index I] oder null
export function diagrammPlan(erg, bezug = 'auto') {
  const w = erg.wurzel;
  let psi = 0;
  const reihe = w.art !== 'parallel';
  if (bezug === 'spannung' || (bezug === 'auto' && !reihe)) psi = -erg.U.winkel;
  else if (bezug === 'strom' || (bezug === 'auto' && reihe)) psi = -erg.I.winkel;
  const diagramme = [];
  const lauf = (n) => {
    if (n.art === 'bauteil' && n.id !== w.id) return;
    const zeiger = [];
    const kette = n.art === 'bauteil' ? [] : n.kinder.map((id) => erg.knoten.get(id));
    const punkt = (praefix, x, extra = {}) => ({
      name: x.id === w.id ? praefix : zeigerName(praefix, x), groesse: praefix === 'U' ? 'spannung' : 'strom',
      betrag: (praefix === 'U' ? x.u : x.i).betrag, grad: grad(praefix === 'U' ? x.u : x.i, psi), ...extra,
    });
    let phase = null;
    if (n.art === 'parallel') {
      zeiger.push(punkt('U', n));
      kette.forEach((c, j) => zeiger.push(punkt('I', c, j ? { an: zeiger.length - 1 } : {})));
      zeiger.push(punkt('I', n, { anzeige: 'betrag' }));
      phase = [0, zeiger.length - 1];
    } else if (n.art === 'reihe') {
      zeiger.push(punkt('I', n));
      kette.forEach((c, j) => zeiger.push(punkt('U', c, j ? { an: zeiger.length - 1 } : {})));
      zeiger.push(punkt('U', n, { anzeige: 'betrag' }));
      phase = [zeiger.length - 1, 0];
    } else {
      zeiger.push(punkt('I', n));
      zeiger.push(punkt('U', n, { anzeige: 'betrag' }));
      phase = [1, 0];
    }
    if (Math.abs(n.z.im) <= 1e-9 * n.z.betrag) phase = null;
    diagramme.push({ id: n.id, titel: n.id === w.id ? 'schaltung.diagramm.gesamt' : (n.art === 'reihe' ? 'schaltung.diagramm.reihe' : 'schaltung.diagramm.parallel'), ausdruck: n.ausdruck, zeiger, phase });
    for (const c of kette) lauf(c);
  };
  lauf(w);
  return { psi, diagramme };
}
