// schaltung-rechenweg.js – der ausführliche Rechenweg einer Schaltung als Formelsatz (rein, ohne DOM): komplexe
// Widerstände der Bauteile, Teilzweige und Gesamtimpedanz, Strom bzw. Spannung, Teilspannungen und Zweigströme,
// Proben nach Kirchhoff, Leistungen, Resonanz. Das Ergebnis sind LaTeX-Zeilen für KaTeX (kern/formelsatz.js):
// komplexe Größen unterstrichen (\underline), imaginäre Einheit \j (aufrecht), Zahlen über kern/zahlformat.js
// (Dezimalkomma bzw. -punkt je Sprache), vier gültige Ziffern.
//   rechenweg(erg) → [{ id, titel (Sprachschlüssel), args: [Text], zeilen: [LaTeX], hinweis?: Sprachschlüssel }]
//   blockLatex(abschnitt) → ein Formelblock (aligned) aus den Zeilen des Abschnitts
//   zahlLatex(x), komplexLatex(z, einheit), polarLatex(z, einheit) – Bausteine (auch für Tests)
import { zahl } from './zahlformat.js';
import { Komplex, GRAD, normGrad } from './komplex.js';
import { nameLatex } from './schaltung.js';

const J = '\\j\\,';
const PRAEFIX = [[1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n']];
const OHNE_PRAEFIX = new Set(['°', '', 'Hz', 'Ω²', 'rad']);

/// Nachkommastellen für n gültige Ziffern
function stellen(x, n = 4) {
  const a = Math.abs(x);
  if (!(a > 0) || !Number.isFinite(a)) return 0;
  return Math.max(0, Math.min(10, n - 1 - Math.floor(Math.log10(a) + 1e-12)));
}

/// Zahl mit vier gültigen Ziffern, überflüssige Nullen weg
export function zahlLatex(x) {
  if (Math.abs(x) < 1e-300) return '0';
  return zahl(x, stellen(x), { kuerzen: true });
}

/// Faktor und Vorsatz so, dass die Zahl nicht winzig oder riesig wird (mA statt 0,01 A, kΩ ab 10 000 Ω)
function praefixFuer(a, einheit) {
  if (OHNE_PRAEFIX.has(einheit) || !(a > 0)) return { f: 1, p: '' };
  if (a >= 1e4) for (const [f, p] of PRAEFIX) if (a / f >= 1 && f >= 1e3) return { f, p };
  if (a < 0.1) for (const [f, p] of PRAEFIX) if (f < 1 && a / f >= 1) return { f, p };
  return { f: 1, p: '' };
}

/// LaTeX einer Einheit (µ aufrecht, Ω als Zeichen)
export function einheitLatex(e) {
  if (!e) return '';
  if (e === 'Ω²') return '\\mathrm{\\Omega^{2}}';
  if (e === 's⁻¹') return '\\mathrm{s^{-1}}';
  const mu = e[0] === 'µ';
  const rest = (mu ? e.slice(1) : e).replace(/Ω/g, '\\Omega ');
  return (mu ? '\\mu ' : '') + `\\mathrm{${rest}}`;
}

/// Zahl mit Einheit: 157,1 Ω (mit Vorsatz bei Bedarf)
export function mitEinheitLatex(x, einheit) {
  const { f, p } = praefixFuer(Math.abs(x), einheit);
  return `${zahlLatex(x / f)}\\,${einheitLatex(p + einheit)}`;
}

/// Winkel in Grad (aus Bogenmaß) für die Anzeige, auf (−180°, 180°]
const gradVon = (rad) => {
  const g = normGrad(rad / GRAD);
  return Math.abs(g) < 1e-9 ? 0 : g;
};
const winkelLatex = (rad) => {
  const g = gradVon(rad);
  return g < 0 ? `{-${zahlLatex(-g)}}^{\\circ}` : `${zahlLatex(g)}^{\\circ}`;
};
const winkelKlammer = (rad) => {
  const g = gradVon(rad);
  return g < 0 ? `(-${zahlLatex(-g)}^{\\circ})` : `${zahlLatex(g)}^{\\circ}`;
};

/// (a + j b) Einheit mit gemeinsamem Vorsatz
export function komplexLatex(z, einheit) {
  const a = Math.max(Math.abs(z.re), Math.abs(z.im));
  const { f, p } = praefixFuer(a, einheit);
  const klein = a * 1e-9;
  const re = Math.abs(z.re) < klein ? 0 : z.re / f;
  const im = Math.abs(z.im) < klein ? 0 : z.im / f;
  return `(${zahlLatex(re)} ${im < 0 ? '-' : '+'} ${J}${zahlLatex(Math.abs(im))})\\,${einheitLatex(p + einheit)}`;
}

/// Betrag ∠ Winkel
export function polarLatex(z, einheit) {
  return `${mitEinheitLatex(z.betrag, einheit)}\\,\\angle\\,${winkelLatex(z.winkel)}`;
}

/// kürzere Schreibweise ohne Zusatz: nur der Betrag mit Winkel in Klammern (für Summen von Winkeln)
function rechnung(lhs, schritte) {
  const s = schritte.filter(Boolean);
  const eins = `${lhs} &= ${s.join(' = ')}`;
  if (eins.length <= 96) return eins;
  return `${lhs} &= ${s[0]}` + s.slice(1).map((x) => ` \\\\ &= ${x}`).join('');
}

/// Blindwiderstand eines Bauteils: X_{L1}
const xName = (b) => `X_{\\mathrm{${b.typ}${b.name.slice(1)}}}`;

const unter = (g, idx) => `\\underline{${g}}${idx ? `_{\\mathrm{${idx}}}` : ''}`;

/// Formelblock eines Abschnitts
export function blockLatex(abschnitt) {
  return `\\begin{aligned} ${abschnitt.zeilen.join(' \\\\[0.7em] ')} \\end{aligned}`;
}

/// der ausführliche Rechenweg
export function rechenweg(erg) {
  const w = erg.wurzel;
  const kn = (id) => erg.knoten.get(id);
  const idx = (n) => (n.id === w.id ? '' : n.id);
  const sym = (g, n) => unter(g, idx(n));
  /// Symbol eines Bauteils immer mit Index (Z_R1 auch beim einzigen Bauteil)
  const symB = (g, n) => unter(g, n.id);
  const kinderVon = (n) => n.kinder.map(kn);
  const etikett = (n) => (n.id === w.id ? n.ausdruck : `${n.id} = ${n.ausdruck}`);
  const alle = Array.from(erg.knoten.values());
  const zusammen = alle.filter((n) => n.art !== 'bauteil');
  const abschnitte = [];
  const neu = (id, titel, args = [], extra = {}) => {
    const a = { id, titel, args, zeilen: [], ...extra };
    abschnitte.push(a);
    return a;
  };
  const q = erg.quelle;
  const spannung = q.art === 'spannung';

  // ----- gegeben -----
  {
    const a = neu('gegeben', 'schaltung.rw.gegeben');
    const g = Komplex.polarGrad(q.betrag, q.winkel);
    const sg = spannung ? 'U' : 'I', e = spannung ? 'V' : 'A';
    a.zeilen.push(rechnung(unter(sg), [`${mitEinheitLatex(q.betrag, e)}\\,\\angle\\,${winkelLatex(q.winkel * GRAD)}`, komplexLatex(g, e)]));
    const braucheOmega = erg.blaetter.some((b) => b.typ !== 'R' && !kn(b.id).werte.gegeben);
    if (braucheOmega) {
      a.zeilen.push(`f &= ${mitEinheitLatex(erg.f, 'Hz')}`);
      a.zeilen.push(rechnung('\\omega', ['2\\pi f', `2\\pi\\cdot ${mitEinheitLatex(erg.f, 'Hz')}`, `${zahlLatex(erg.omega)}\\,${einheitLatex('s⁻¹')}`]));
    }
    for (const b of erg.blaetter) {
      const wv = kn(b.id).werte;
      if (b.typ === 'R') a.zeilen.push(`${nameLatex(b.name)} &= ${mitEinheitLatex(wv.si, 'Ω')}`);
      else if (wv.gegeben) a.zeilen.push(`${xName(b)} &= ${zahlLatex(wv.wert)}\\,${einheitLatex('Ω')}`);
      else a.zeilen.push(`${nameLatex(b.name)} &= ${zahlLatex(wv.wert)}\\,${einheitLatex(wv.einheit)}`);
    }
  }

  // ----- Blindwiderstände -----
  const blind = erg.blaetter.filter((b) => b.typ !== 'R' && !kn(b.id).werte.gegeben);
  if (blind.length) {
    const a = neu('blind', 'schaltung.rw.blind');
    for (const b of blind) {
      const wv = kn(b.id).werte;
      const X = xName(b);
      const L = nameLatex(b.name);
      const wert = `${zahlLatex(wv.wert)}\\,${einheitLatex(wv.einheit)}`;
      if (b.typ === 'L') {
        a.zeilen.push(rechnung(X, [`\\omega ${L}`, `2\\pi f ${L}`, `2\\pi\\cdot ${mitEinheitLatex(erg.f, 'Hz')}\\cdot ${wert}`, mitEinheitLatex(wv.X, 'Ω')]));
      } else {
        a.zeilen.push(rechnung(X, [`\\frac{1}{\\omega ${L}}`, `\\frac{1}{2\\pi f ${L}}`, `\\frac{1}{2\\pi\\cdot ${mitEinheitLatex(erg.f, 'Hz')}\\cdot ${wert}}`, mitEinheitLatex(wv.X, 'Ω')]));
      }
    }
  }

  // ----- komplexe Widerstände der Bauteile -----
  {
    const a = neu('einzel', 'schaltung.rw.einzel');
    for (const b of erg.blaetter) {
      const wv = kn(b.id).werte;
      const X = xName(b);
      if (b.typ === 'R') a.zeilen.push(rechnung(symB('Z', b), [nameLatex(b.name), mitEinheitLatex(wv.R, 'Ω')]));
      else if (b.typ === 'L') a.zeilen.push(rechnung(symB('Z', b), [`${J}${X}`, `${J}${mitEinheitLatex(wv.X, 'Ω')}`]));
      else a.zeilen.push(rechnung(symB('Z', b), [`-${J}${X}`, `-${J}${mitEinheitLatex(wv.X, 'Ω')}`]));
    }
    if (w.art === 'bauteil') a.zeilen.push(rechnung(sym('Z', w), [symB('Z', w), komplexLatex(w.z, 'Ω')]));
  }

  // ----- Teilzweige und Gesamtimpedanz (von innen nach außen) -----
  const nachNull = (n, liste) => { if (n.kinder) for (const id of n.kinder) nachNull(kn(id), liste); if (n.art !== 'bauteil') liste.push(n); return liste; };
  const innen = nachNull(w, []);
  if (innen.length) {
    const a = neu('zweige', 'schaltung.rw.zweige');
    for (const n of innen) {
      const ks = kinderVon(n);
      const lhs = sym('Z', n);
      const polar = n.z.betrag > 0 ? polarLatex(n.z, 'Ω') : '0\\,\\Omega';
      if (n.art === 'reihe') {
        a.zeilen.push(rechnung(lhs, [
          ks.map((c) => (c.art === 'bauteil' ? symB('Z', c) : sym('Z', c))).join(' + '),
          ks.map((c) => komplexLatex(c.z, 'Ω')).join(' + '),
          komplexLatex(n.z, 'Ω'),
          polar,
        ]));
      } else if (ks.length === 2) {
        const [c1, c2] = ks;
        const s1 = c1.art === 'bauteil' ? symB('Z', c1) : sym('Z', c1);
        const s2 = c2.art === 'bauteil' ? symB('Z', c2) : sym('Z', c2);
        const prod = c1.z.mal(c2.z), summe = c1.z.plus(c2.z);
        a.zeilen.push(rechnung(`${s1}\\cdot ${s2}`, [`${komplexLatex(c1.z, 'Ω')}\\cdot ${komplexLatex(c2.z, 'Ω')}`, komplexLatex(prod, 'Ω²')]));
        a.zeilen.push(rechnung(`${s1}+${s2}`, [`${komplexLatex(c1.z, 'Ω')} + ${komplexLatex(c2.z, 'Ω')}`, komplexLatex(summe, 'Ω')]));
        a.zeilen.push(rechnung(lhs, [
          `\\frac{${s1}\\cdot ${s2}}{${s1}+${s2}}`,
          `\\frac{${komplexLatex(prod, 'Ω²')}}{${komplexLatex(summe, 'Ω')}}`,
          komplexLatex(n.z, 'Ω'),
          polar,
        ]));
      } else {
        // mehr als zwei Zweige: über die Leitwerte
        ks.forEach((c, j) => {
          const s = c.art === 'bauteil' ? symB('Z', c) : sym('Z', c);
          a.zeilen.push(rechnung(c.art === 'bauteil' ? symB('Y', c) : sym('Y', c), [`\\frac{1}{${s}}`, `\\frac{1}{${komplexLatex(c.z, 'Ω')}}`, komplexLatex(n.yk[j], 'S')]));
        });
        const ysym = sym('Y', n);
        a.zeilen.push(rechnung(ysym, [
          ks.map((c) => (c.art === 'bauteil' ? symB('Y', c) : sym('Y', c))).join(' + '),
          ks.map((c, j) => komplexLatex(n.yk[j], 'S')).join(' + '),
          komplexLatex(n.y, 'S'),
        ]));
        a.zeilen.push(rechnung(lhs, [`\\frac{1}{${ysym}}`, `\\frac{1}{${komplexLatex(n.y, 'S')}}`, komplexLatex(n.z, 'Ω'), polar]));
      }
      // Betrag und Winkel aus Real- und Imaginärteil
      if (n.z.betrag > 0) {
        const re = n.z.re, im = n.z.im;
        const R = mitEinheitLatex(re, 'Ω'), X = mitEinheitLatex(im, 'Ω');
        a.zeilen.push(rechnung(`\\lvert ${lhs}\\rvert`, [
          `\\sqrt{(\\mathrm{Re}\\,${lhs})^{2} + (\\mathrm{Im}\\,${lhs})^{2}}`,
          `\\sqrt{(${R})^{2} + (${X})^{2}}`, mitEinheitLatex(n.z.betrag, 'Ω'),
        ]));
        if (Math.abs(re) > 1e-9 * n.z.betrag) {
          a.zeilen.push(rechnung('\\varphi', [`\\arctan\\frac{\\mathrm{Im}\\,${lhs}}{\\mathrm{Re}\\,${lhs}}`, `\\arctan\\frac{${zahlLatex(im)}}{${zahlLatex(re)}}`, winkelLatex(n.z.winkel)]));
        } else {
          a.zeilen.push(rechnung('\\varphi', [`${im < 0 ? '-' : '+'}90^{\\circ}`]));
        }
      }
    }
  }

  // ----- Strom bzw. Spannung der Quelle -----
  {
    const a = neu('quelle', spannung ? 'schaltung.rw.strom' : 'schaltung.rw.spannung');
    const Zs = sym('Z', w), Us = sym('U', w), Is = sym('I', w);
    if (spannung) {
      a.zeilen.push(rechnung(Is, [
        `\\frac{${Us}}{${Zs}}`,
        `\\frac{${polarLatex(erg.U, 'V')}}{${polarLatex(erg.Z, 'Ω')}}`,
        `\\frac{${mitEinheitLatex(erg.U.betrag, 'V')}}{${mitEinheitLatex(erg.Z.betrag, 'Ω')}}\\,\\angle\\,(${winkelKlammer(erg.U.winkel)} - ${winkelKlammer(erg.Z.winkel)})`,
        polarLatex(erg.I, 'A'),
        komplexLatex(erg.I, 'A'),
      ]));
    } else {
      a.zeilen.push(rechnung(Us, [
        `${Is}\\cdot ${Zs}`,
        `${polarLatex(erg.I, 'A')}\\cdot ${polarLatex(erg.Z, 'Ω')}`,
        `${mitEinheitLatex(erg.I.betrag, 'A')}\\cdot ${mitEinheitLatex(erg.Z.betrag, 'Ω')}\\,\\angle\\,(${winkelKlammer(erg.I.winkel)} + ${winkelKlammer(erg.Z.winkel)})`,
        polarLatex(erg.U, 'V'),
        komplexLatex(erg.U, 'V'),
      ]));
    }
  }

  // ----- Teilspannungen und Zweigströme (von außen nach innen) -----
  for (const n of zusammen) {
    const ks = kinderVon(n);
    const reihe = n.art === 'reihe';
    const a = neu('teil' + n.id, reihe ? 'schaltung.rw.teilReihe' : 'schaltung.rw.teilParallel', [etikett(n)]);
    const Ns = reihe ? sym('I', n) : sym('U', n);
    for (const c of ks) {
      const zs = c.art === 'bauteil' ? symB('Z', c) : sym('Z', c);
      const cs = reihe ? (c.art === 'bauteil' ? symB('U', c) : sym('U', c)) : (c.art === 'bauteil' ? symB('I', c) : sym('I', c));
      if (reihe) {
        a.zeilen.push(rechnung(cs, [
          `${zs}\\cdot ${Ns}`,
          `${polarLatex(c.z, 'Ω')}\\cdot ${polarLatex(n.i, 'A')}`,
          `${mitEinheitLatex(c.z.betrag, 'Ω')}\\cdot ${mitEinheitLatex(n.i.betrag, 'A')}\\,\\angle\\,(${winkelKlammer(c.z.winkel)} + ${winkelKlammer(n.i.winkel)})`,
          polarLatex(c.u, 'V'),
          komplexLatex(c.u, 'V'),
        ]));
      } else {
        a.zeilen.push(rechnung(cs, [
          `\\frac{${Ns}}{${zs}}`,
          `\\frac{${polarLatex(n.u, 'V')}}{${polarLatex(c.z, 'Ω')}}`,
          `\\frac{${mitEinheitLatex(n.u.betrag, 'V')}}{${mitEinheitLatex(c.z.betrag, 'Ω')}}\\,\\angle\\,(${winkelKlammer(n.u.winkel)} - ${winkelKlammer(c.z.winkel)})`,
          polarLatex(c.i, 'A'),
          komplexLatex(c.i, 'A'),
        ]));
      }
    }
  }

  // ----- Proben nach Kirchhoff -----
  for (const p of erg.proben) {
    const n = kn(p.knoten);
    const ks = kinderVon(n);
    const masche = p.art === 'masche';
    const g = masche ? 'U' : 'I', e = masche ? 'V' : 'A';
    const a = neu('probe' + n.id, masche ? 'schaltung.rw.probeMasche' : 'schaltung.rw.probeKnoten', [etikett(n)]);
    const s = (c) => (c.art === 'bauteil' ? symB(g, c) : sym(g, c));
    a.zeilen.push(rechnung(ks.map(s).join(' + '), [
      ks.map((c) => komplexLatex(masche ? c.u : c.i, e)).join(' + '),
      komplexLatex(p.summe, e),
      `${sym(g, n)}\\;\\checkmark`,
    ]));
  }

  // ----- Leistungen -----
  {
    const a = neu('leistung', 'schaltung.rw.leistung', [], { hinweis: `schaltung.hinweis.${erg.art}` });
    const Us = sym('U', w), Is = sym('I', w);
    a.zeilen.push(rechnung('\\varphi', [
      '\\varphi_{u}-\\varphi_{i}',
      `${winkelKlammer(erg.U.winkel)} - ${winkelKlammer(erg.I.winkel)}`,
      winkelLatex(erg.phi),
    ]));
    a.zeilen.push(rechnung(unter('S'), [
      `${Us}\\cdot ${unter('I', idx(w))}^{*}`,
      `${polarLatex(erg.U, 'V')}\\cdot ${polarLatex(erg.I.konj(), 'A')}`,
      `${mitEinheitLatex(erg.Sb, 'VA')}\\,\\angle\\,${winkelLatex(erg.phi)}`,
      komplexLatex(erg.S, 'VA'),
    ]));
    const U = mitEinheitLatex(erg.U.betrag, 'V'), I = mitEinheitLatex(erg.I.betrag, 'A');
    a.zeilen.push(rechnung('P', ['\\mathrm{Re}\\,\\underline{S}', `U\\,I\\cos\\varphi`, `${U}\\cdot ${I}\\cdot\\cos ${winkelKlammer(erg.phi)}`, mitEinheitLatex(erg.P, 'W')]));
    a.zeilen.push(rechnung('Q', ['\\mathrm{Im}\\,\\underline{S}', `U\\,I\\sin\\varphi`, `${U}\\cdot ${I}\\cdot\\sin ${winkelKlammer(erg.phi)}`, mitEinheitLatex(erg.Q, 'var')]));
    a.zeilen.push(rechnung('S', ['U\\,I', `${U}\\cdot ${I}`, mitEinheitLatex(erg.Sb, 'VA')]));
    a.zeilen.push(rechnung('\\cos\\varphi', ['\\frac{P}{S}', `\\frac{${mitEinheitLatex(erg.P, 'W')}}{${mitEinheitLatex(erg.Sb, 'VA')}}`, zahl(erg.cosPhi, 4, { kuerzen: true })]));
    // Leistungsbilanz: Wirkleistung nur im Widerstand, Blindleistung in L und C
    const Rs = erg.blaetter.filter((b) => b.typ === 'R'), Xs = erg.blaetter.filter((b) => b.typ !== 'R');
    if (Rs.length) {
      const teile = Rs.map((b) => kn(b.id));
      a.zeilen.push(rechnung('P', [
        Rs.map((b) => `\\lvert ${symB('I', b)}\\rvert^{2}${nameLatex(b.name)}`).join(' + '),
        teile.map((n) => `(${mitEinheitLatex(n.i.betrag, 'A')})^{2}\\cdot ${mitEinheitLatex(n.werte.R, 'Ω')}`).join(' + '),
        mitEinheitLatex(teile.reduce((s, n) => s + n.i.betrag * n.i.betrag * n.werte.R, 0), 'W'),
      ]));
    }
    if (Xs.length) {
      const teile = Xs.map((b) => kn(b.id));
      const vz = (n) => (n.typ === 'L' ? '+' : '-');
      const sQ = (b, n) => `${vz(n)}\\lvert ${symB('I', b)}\\rvert^{2}${xName(b)}`;
      a.zeilen.push(rechnung('Q', [
        Xs.map((b, j) => sQ(b, teile[j])).join(' ').replace(/^\+/, ''),
        teile.map((n) => `${vz(n)}(${mitEinheitLatex(n.i.betrag, 'A')})^{2}\\cdot ${mitEinheitLatex(n.werte.X, 'Ω')}`).join(' ').replace(/^\+/, ''),
        mitEinheitLatex(teile.reduce((s, n) => s + (n.typ === 'L' ? 1 : -1) * n.i.betrag * n.i.betrag * n.werte.X, 0), 'var'),
      ]));
    }
  }

  // ----- Resonanz -----
  if (erg.f0) {
    const a = neu('resonanz', 'schaltung.rw.resonanz', [], erg.resonanz ? { hinweis: w.art === 'reihe' ? 'schaltung.hinweis.resonanzReihe' : 'schaltung.hinweis.resonanzParallel' } : {});
    const L = mitEinheitLatex(erg.L, 'H'), C = mitEinheitLatex(erg.C, 'F');
    a.zeilen.push(rechnung('f_{0}', ['\\frac{1}{2\\pi\\sqrt{LC}}', `\\frac{1}{2\\pi\\sqrt{${L}\\cdot ${C}}}`, mitEinheitLatex(erg.f0, 'Hz')]));
    if (erg.f) a.zeilen.push(rechnung('\\frac{f}{f_{0}}', [`\\frac{${mitEinheitLatex(erg.f, 'Hz')}}{${mitEinheitLatex(erg.f0, 'Hz')}}`, zahl(erg.f / erg.f0, 4, { kuerzen: true })]));
  } else if (erg.resonanz) {
    neu('resonanz', 'schaltung.rw.resonanz', [], { hinweis: 'schaltung.hinweis.resonanz', zeilen: [rechnung('\\mathrm{Im}\\,\\underline{Z}', ['0'])] });
  }
  return abschnitte;
}
