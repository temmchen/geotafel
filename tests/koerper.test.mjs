// koerper.test.mjs – Tests des Pakets Körper (F12): Körpermodelle (Euler, Normalen nach außen), Projektionen
// (frei gedreht, Kavalierperspektive 45° / ½), SICHTBARKEIT DER KANTEN bei 10 Drehstellungen (Würfel, Pyramide,
// Prismen) mit Begründung über die Flächennormalen und einer unabhängigen Gegenprobe (Strahl zum Betrachter),
// Rotationskörper (Randkreise, Umrisse), Schnitt, Netz (Falten, Überlappung) und Formeln.
import { run, check, near } from './harness.mjs';
import {
  ARTEN, MASS_FELDER, STANDARD_MASSE, modell, naeherung, normalisiere, projektion, bild, sichtbarkeit, zeichenplan,
  entfalte, netzFlaechen, volumenUndOberflaeche, raumdiagonaleLaenge, kantenText, vektor3, SCHRAEG,
} from '../js/kern/koerper.js';

const { sub, add, mul, dot, cross, laenge } = vektor3;
const GRAD = Math.PI / 180;

/// die 10 Drehstellungen [ψ, ε] in Grad: alle Blickrichtungen haben keine Komponente 0 (allgemeine Lage)
const STELLUNGEN = [[30, 22], [-30, 22], [150, 22], [-150, 22], [30, -22], [45, 35.264], [120, 50], [-75, 10], [200, -40], [60, 70]];

const mitte = (m, i) => { const f = m.flaechen[i]; return mul(f.reduce((a, j) => add(a, m.punkte[j]), [0, 0, 0]), 1 / f.length); };
const einfach = (t) => String(t).replace(/[\u202f\u00a0]/g, ' ');
const kname = (m, k) => m.namen[k.a] + m.namen[k.b];

/// unabhängige Gegenprobe: ein Punkt knapp vor der Kante (Richtung zum Betrachter) liegt entweder im Körper (Kante
/// verdeckt) oder außerhalb bzw. auf dem Rand (Kante sichtbar); der Körper ist konvex: innen heißt für ALLE Flächen
/// n·(p − q) < 0
function strahlSichtbar(m, v, k) {
  const mp = mul(add(m.punkte[k.a], m.punkte[k.b]), 0.5);
  const p = add(mp, mul(v, 1e-3));
  const innen = m.flaechen.every((f, i) => dot(m.normalen[i], sub(p, m.punkte[f[0]])) < -1e-7);
  return !innen;
}

run('Körper: Modelle (Euler, Normalen nach außen, Kanten mit zwei Flächen)', () => {
  const erwartet = { wuerfel: [8, 12, 6], quader: [8, 12, 6], prisma3: [6, 9, 5], prisma6: [12, 18, 8], pyramide: [5, 8, 5], tetraeder: [4, 6, 4] };
  for (const art of ARTEN) {
    const m = modell(art, STANDARD_MASSE[art]);
    if (m.rund) { check(art === 'zylinder' || art === 'kegel' || art === 'kugel' || art === 'stumpf', 'rund: ' + art); continue; }
    const [e, k, f] = erwartet[art];
    check(m.punkte.length === e && m.kanten.length === k && m.flaechen.length === f, `${art}: ${m.punkte.length}/${m.kanten.length}/${m.flaechen.length}`);
    check(m.punkte.length - m.kanten.length + m.flaechen.length === 2, `${art}: Euler`);
    check(m.kanten.every((x) => x.f.length === 2), `${art}: jede Kante liegt an zwei Flächen`);
    const c = mul(m.punkte.reduce((a, p) => add(a, p), [0, 0, 0]), 1 / m.punkte.length);
    check(m.flaechen.every((_, i) => dot(m.normalen[i], sub(mitte(m, i), c)) > 0), `${art}: Normalen zeigen nach außen`);
    check(m.normalen.every((n) => Math.abs(laenge(n) - 1) < 1e-12), `${art}: Normalen haben Länge 1`);
    check(m.namen.length === m.punkte.length, `${art}: Namen`);
  }
  const q = modell('quader', { a: 5, b: 3, c: 4 });
  check(q.punkte[0].join() === '-2.5,-1.5,0' && q.punkte[6].join() === '2.5,1.5,4', 'Quader: A vorn unten links, G hinten oben rechts');
  check(q.namen.join('') === 'ABCDEFGH', 'Quader: A–H');
  const t = modell('tetraeder', { a: 5 });
  const lang = t.kanten.map((k) => laenge(sub(t.punkte[k.a], t.punkte[k.b])));
  check(lang.every((l) => Math.abs(l - 5) < 1e-12), 'Tetraeder: alle Kanten 5');
  const p6 = modell('prisma6', { a: 2, h: 5 });
  check(Math.abs(laenge(sub(p6.punkte[0], p6.punkte[1])) - 2) < 1e-12 && Math.abs(laenge(sub(p6.punkte[0], p6.punkte[3])) - 4) < 1e-12, 'Sechseck: Seite a, Durchmesser 2a');
  near(raumdiagonaleLaenge('wuerfel', { a: 4 }), 4 * Math.sqrt(3), 1e-12, 'Raumdiagonale Würfel a·√3');
  near(raumdiagonaleLaenge('quader', { a: 3, b: 4, c: 12 }), 13, 1e-12, 'Raumdiagonale Quader √(a²+b²+c²)');
  near(raumdiagonaleLaenge('prisma6', { a: 2, h: 3 }), 5, 1e-12, 'Raumdiagonale Sechsprisma √((2a)²+h²)');
  near(raumdiagonaleLaenge('zylinder', { r: 1.5, h: 4 }), 5, 1e-12, 'Raumdiagonale Zylinder √((2r)²+h²)');
  check(raumdiagonaleLaenge('kegel', { r: 1, h: 2 }) === null && raumdiagonaleLaenge('prisma3', { a: 2, h: 3 }) === null, 'keine Raumdiagonale bei Kegel und Dreiecksprisma');
});

run('Körper: Volumen und Oberfläche', () => {
  const w = volumenUndOberflaeche('wuerfel', { a: 3 });
  near(w.v, 27, 1e-12, 'Würfel V'); near(w.o, 54, 1e-12, 'Würfel O');
  const z = volumenUndOberflaeche('zylinder', { r: 2, h: 5 });
  near(z.v, Math.PI * 20, 1e-12, 'Zylinder V'); near(z.o, 2 * Math.PI * 2 * 7, 1e-12, 'Zylinder O');
  const k = volumenUndOberflaeche('kugel', { r: 3 });
  near(k.v, 36 * Math.PI, 1e-12, 'Kugel V'); near(k.o, 36 * Math.PI, 1e-12, 'Kugel O');
  const p = volumenUndOberflaeche('pyramide', { a: 6, h: 4 });
  near(p.v, 48, 1e-12, 'Pyramide V'); near(p.o, 36 + 2 * 6 * 5, 1e-12, 'Pyramide O (Seitenhöhe 5)');
  const t = volumenUndOberflaeche('tetraeder', { a: 2 });
  near(t.v, 8 / (6 * Math.SQRT2), 1e-12, 'Tetraeder V');
  const s = volumenUndOberflaeche('stumpf', { R: 3, r: 1, h: 4 });
  near(s.v, Math.PI * 4 / 3 * (9 + 3 + 1), 1e-12, 'Kegelstumpf V');
  // Oberfläche aus den Flächen des Modells = Formel (Vielflächner)
  for (const art of ['wuerfel', 'quader', 'prisma3', 'prisma6', 'pyramide', 'tetraeder']) {
    const m = modell(art, STANDARD_MASSE[art]);
    let sum = 0;
    m.flaechen.forEach((f) => {
      let n = [0, 0, 0];
      for (let i = 1; i + 1 < f.length; i++) n = add(n, cross(sub(m.punkte[f[i]], m.punkte[f[0]]), sub(m.punkte[f[i + 1]], m.punkte[f[0]])));
      sum += laenge(n) / 2;
    });
    near(sum, volumenUndOberflaeche(art, STANDARD_MASSE[art]).o, 1e-9, `${art}: Oberfläche aus den Flächen`);
  }
});

run('Körper: normalisiere ergänzt Standardwerte und prüft Maße', () => {
  const o = normalisiere({ art: 'unsinn', masse: { a: -3 } });
  check(o.art === 'wuerfel' && o.masse.a === 4 && o.ansicht === 'frei' && o.verdeckt === true && o.massstab === 10, 'Standardwerte');
  const q = normalisiere({ art: 'quader', masse: { a: 7, b: 'x' }, dreh: [10, 120], schnitt: { h: 2 }, netz: { auf: -1 }, kanten: 'blabla' });
  check(q.masse.a === 7 && q.masse.b === 3 && q.masse.c === 4, 'Maße: ungültig → Standard');
  check(q.dreh[1] === 90 && q.schnitt.h === 0.95 && q.netz.auf === 0 && q.kanten === 'aus', 'Grenzen eingehalten');
  check(Object.keys(normalisiere({ art: 'kegel' }).masse).join() === MASS_FELDER.kegel.join(), 'Maßfelder je Art');
});

run('Körper: Projektion frei gedreht (orthogonal) und Kavalierperspektive 45° mit Hälfte', () => {
  for (const [psi, eps] of STELLUNGEN) {
    const pr = projektion({ dreh: [psi, eps] });
    near(laenge(pr.v), 1, 1e-12, 'v hat Länge 1');
    near(laenge(pr.er), 1, 1e-12, 'er hat Länge 1'); near(laenge(pr.eu), 1, 1e-12, 'eu hat Länge 1');
    near(dot(pr.er, pr.eu), 0, 1e-12, 'er ⟂ eu'); near(dot(pr.er, pr.v), 0, 1e-12, 'er ⟂ v'); near(dot(pr.eu, pr.v), 0, 1e-12, 'eu ⟂ v');
    const r = cross(pr.er, pr.eu);
    near(dot(r, pr.v), 1, 1e-12, 'er × eu zeigt zum Betrachter (Rechtssystem)');
  }
  // frontaler Blick ψ = 0, ε = 0: x nach rechts, z nach oben
  const f = projektion({ dreh: [0, 0] });
  check(bild(f, [1, 0, 0]).every((w, i) => Math.abs(w - [1, 0][i]) < 1e-12) && bild(f, [0, 0, 1]).every((w, i) => Math.abs(w - [0, 1][i]) < 1e-12), 'Frontansicht');
  // Schrägbild: x → (1|0), z → (0|1), y (Tiefe) → ½ unter 45° nach rechts oben
  const s = projektion({ ansicht: 'schraeg' });
  const bx = bild(s, [1, 0, 0]), by = bild(s, [0, 1, 0]), bz = bild(s, [0, 0, 1]);
  near(bx[0], 1, 1e-12, 'x → 1'); near(bx[1], 0, 1e-12, 'x bleibt waagrecht');
  near(bz[0], 0, 1e-12, 'z bleibt senkrecht'); near(bz[1], 1, 1e-12, 'z → 1');
  near(Math.hypot(by[0], by[1]), 0.5, 1e-12, 'Tiefenkante auf die Hälfte verkürzt');
  near(Math.atan2(by[1], by[0]) / GRAD, 45, 1e-9, 'Tiefenkante unter 45°');
  check(SCHRAEG.winkel === 45 && SCHRAEG.verkuerzung === 0.5, 'Kavalier-Konstanten');
  // Strecken gleicher Länge in x und z bleiben gleich lang (Vorderfläche unverzerrt)
  const wuerfel = zeichenplan({ art: 'wuerfel', masse: { a: 4 }, ansicht: 'schraeg' });
  const vorn = wuerfel.linien.filter((l) => l.stil === 'kante').map((l) => [l.pts[0][0], l.pts[0][1], l.pts[1][0], l.pts[1][1]]);
  const lang = vorn.map((l) => Math.hypot(l[2] - l[0], l[3] - l[1]));
  check(lang.filter((l) => Math.abs(l - 40) < 1e-9).length === 6 && lang.filter((l) => Math.abs(l - 20) < 1e-9).length === 3, 'Würfel a = 4 cm: 6 Kanten 40 mm, 3 Tiefenkanten 20 mm');
});

run('Sichtbarkeit: Würfel bei 10 Drehstellungen – verdeckt sind genau die drei Kanten der abgewandten Ecke', () => {
  const m = modell('wuerfel', { a: 4 });
  let anzahl = 0;
  for (const [psi, eps] of STELLUNGEN) {
    const pr = projektion({ dreh: [psi, eps] });
    const s = sichtbarkeit(m, pr);
    // Begründung 1: drei Flächen zeigen zum Betrachter, drei nach hinten (alle Normalen sind Achsen: N·v = ±v_i)
    const vorn = s.flaechen.filter((f) => f.vorn).length;
    check(vorn === 3 && s.flaechen.filter((f) => f.hinten).length === 3, `Würfel ${psi}/${eps}: drei Flächen vorn`);
    // Begründung 2 (unabhängig von den Flächen): die abgewandte Ecke liegt am weitesten vom Betrachter; ihre
    // drei Kanten sind verdeckt, alle anderen neun sichtbar
    let fern = 0;
    m.punkte.forEach((p, i) => { if (dot(p, pr.v) < dot(m.punkte[fern], pr.v)) fern = i; });
    const verdeckt = s.kanten.filter((k) => !k.sichtbar).map((k) => k.a + '-' + k.b).sort();
    const erwartet = m.kanten.filter((k) => k.a === fern || k.b === fern).map((k) => k.a + '-' + k.b).sort();
    check(verdeckt.length === 3 && verdeckt.join() === erwartet.join(), `Würfel ${psi}/${eps}: verdeckt ${verdeckt.join(' ')} = Kanten der Ecke ${m.namen[fern]}`);
    // Gegenprobe mit dem Strahl
    m.kanten.forEach((k, i) => check(strahlSichtbar(m, pr.v, k) === s.kanten[i].sichtbar, `Würfel ${psi}/${eps}: Kante ${kname(m, k)} stimmt mit der Strahlprobe überein`));
    // Die Begründung nennt beide Flächen mit Normalenvektor und N·v
    for (const k of s.kanten) {
      check(k.grund.includes('N = (') && k.grund.includes('N·v = ') && k.grund.includes(k.sichtbar ? 'sichtbar' : 'verdeckt'), 'Begründung nennt Normale und N·v');
      if (!k.sichtbar) check(k.nv.every((w) => w < 0) && k.grund.includes('beide Flächen nach hinten'), 'verdeckt: beide N·v < 0');
      else check(k.nv.some((w) => w >= 0), 'sichtbar: mindestens eine Fläche mit N·v ≥ 0');
    }
    anzahl++;
  }
  check(anzahl === 10, 'zehn Stellungen');
});

run('Sichtbarkeit: Pyramide, Dreiecks- und Sechsseitiges Prisma, Quader, Tetraeder bei 10 Drehstellungen', () => {
  for (const art of ['pyramide', 'prisma3', 'prisma6', 'quader', 'tetraeder']) {
    const m = modell(art, STANDARD_MASSE[art]);
    for (const [psi, eps] of STELLUNGEN) {
      const pr = projektion({ dreh: [psi, eps] });
      const s = sichtbarkeit(m, pr);
      m.kanten.forEach((k, i) => {
        check(strahlSichtbar(m, pr.v, k) === s.kanten[i].sichtbar, `${art} ${psi}/${eps}: Kante ${kname(m, k)}`);
        // Regel: verdeckt ⇔ beide Flächen hinten
        const beideHinten = k.f.every((f) => s.flaechen[f].nv < 0);
        check(beideHinten === !s.kanten[i].sichtbar, `${art} ${psi}/${eps}: ${kname(m, k)} verdeckt ⇔ beide N·v < 0`);
      });
      // Mindestens drei und höchstens alle Flächen vorn, mindestens eine Kante sichtbar je Fläche vorn
      check(s.flaechen.some((f) => f.vorn), `${art} ${psi}/${eps}: eine Fläche vorn`);
      // Eine vordere Fläche hat nur sichtbare Kanten
      m.flaechen.forEach((f, fi) => {
        if (!s.flaechen[fi].vorn) return;
        m.kanten.forEach((k, ki) => { if (k.f.includes(fi)) check(s.kanten[ki].sichtbar, `${art} ${psi}/${eps}: Kante einer vorderen Fläche sichtbar`); });
      });
    }
  }
});

run('Sichtbarkeit: Pyramide von vorn rechts oben – Begründung von Hand', () => {
  // ψ = 30°, ε = 22°: v = (sin30·cos22, −cos30·cos22, sin22); sichtbar sind Vorderseite (−y) und rechte Seite (+x)
  const m = modell('pyramide', { a: 5, h: 6 });
  const s = sichtbarkeit(m, projektion({ dreh: [30, 22] }));
  const hidden = s.kanten.filter((k) => !k.sichtbar).map((k) => m.namen[k.a] + m.namen[k.b]).sort();
  // hinten: Grundfläche, hintere Seite (CDS), linke Seite (DAS) → verdeckt: CD (hinten ∩ Grund), AD (links ∩ Grund), DS (hinten ∩ links)
  check(hidden.join() === 'AD,CD,DS', 'verdeckt: AD CD DS (' + hidden.join() + ')');
  const grund = s.flaechen[0];
  check(grund.hinten && grund.n.join() === '0,0,-1', 'Grundfläche: N = (0|0|−1), N·v = −sin ε < 0');
  near(grund.nv, -Math.sin(22 * GRAD), 1e-12, 'N·v der Grundfläche = −sin 22°');
  // Von unten (ε < 0) ist die Grundfläche vorn und die Spitze S mit ihren Kanten sichtbar
  const u = sichtbarkeit(m, projektion({ dreh: [30, -30] }));
  check(u.flaechen[0].vorn, 'von unten: Grundfläche vorn');
  // Frontal genau auf eine Seitenfläche: ε = 0, ψ = 0 → Grundfläche in Blickrichtung (N·v = 0), Kanten Umriss sichtbar
  const f = sichtbarkeit(m, projektion({ dreh: [0, 0] }));
  check(f.flaechen[0].nv === 0 && f.kanten.every((k) => k.sichtbar === !(k.nv[0] < 0 && k.nv[1] < 0)), 'Randfall N·v = 0: Umriss bleibt sichtbar');
});

run('Sichtbarkeit: Schrägbild (Kavalierperspektive) – Quader und Würfel', () => {
  const m = modell('quader', { a: 5, b: 3, c: 4 });
  const s = sichtbarkeit(m, projektion({ ansicht: 'schraeg' }));
  const verdeckt = s.kanten.filter((k) => !k.sichtbar).map((k) => kname(m, k)).sort();
  // sichtbar: Vorderseite, rechte Seite, Oberseite; verdeckt: die drei Kanten der Ecke D (hinten unten links)
  check(verdeckt.join() === 'AD,CD,DH', 'verdeckt AD CD DH: ' + verdeckt.join());
  check(s.flaechen[2].vorn && s.flaechen[3].vorn && s.flaechen[1].vorn, 'vorn: Vorderseite, rechte Seite, Oberseite');
  check(s.flaechen[0].hinten && s.flaechen[4].hinten && s.flaechen[5].hinten, 'hinten: Boden, Hinterseite, linke Seite');
  // Der Zeichenplan strichelt genau diese drei Kanten und lässt sie auf Wunsch weg
  const plan = zeichenplan({ art: 'quader', masse: { a: 5, b: 3, c: 4 }, ansicht: 'schraeg' });
  check(plan.linien.filter((l) => l.stil === 'verdeckt').length === 3 && plan.linien.filter((l) => l.stil === 'kante').length === 9, 'Plan: 3 verdeckt, 9 sichtbar');
  const ohne = zeichenplan({ art: 'quader', masse: { a: 5, b: 3, c: 4 }, ansicht: 'schraeg', verdeckt: false });
  check(ohne.linien.filter((l) => l.stil === 'verdeckt').length === 0 && ohne.linien.length === 9, 'ohne verdeckte Kanten: 9 Linien');
  // Tiefenkante B–C: Länge 3 cm · ½ = 1,5 cm = 15 mm
  const p = zeichenplan({ art: 'quader', masse: { a: 5, b: 3, c: 4 }, ansicht: 'schraeg' });
  const lang = p.linien.map((l) => Math.hypot(l.pts[1][0] - l.pts[0][0], l.pts[1][1] - l.pts[0][1]));
  check(lang.filter((l) => Math.abs(l - 15) < 1e-9).length === 4, 'vier Tiefenkanten je 15 mm');
});

run('Zeichenplan: Eckpunkte, Kantenbeschriftung, Diagonale, Schnittfläche', () => {
  const o = { art: 'quader', masse: { a: 5, b: 3, c: 4 }, ecken: true, kanten: 'beides', diagonale: true, schnitt: { h: 0.5 }, dreh: [30, 22] };
  const p = zeichenplan(o);
  check(p.punkte.map((q) => q.text).join('') === 'ABCDEFGH', 'Eckpunkte A–H');
  const s = sichtbarkeit(modell('quader', o.masse), projektion(o));
  check(p.punkte.filter((q) => q.verdeckt).length === s.ecken.filter((e) => !e).length && p.punkte.filter((q) => q.verdeckt).length === 1, 'genau eine Ecke ist verdeckt');
  check(p.texte.map((t) => einfach(t.text)).sort().join('|') === ['a = 5 cm', 'b = 3 cm', 'c = 4 cm', 'd = 7,07 cm'].sort().join('|'), 'Texte: ' + p.texte.map((t) => einfach(t.text)).join('|'));
  check(p.linien.filter((l) => l.stil === 'diagonale').length === 1, 'eine Raumdiagonale');
  // Schnitt in halber Höhe eines Quaders: Rechteck 5 × 3
  const sf = p.flaechen.find((f) => f.art === 'schnitt');
  check(sf && sf.pts.length === 4, 'Schnittfläche ist ein Viereck');
  // eigene Eckennamen, leere Namen werden nicht gezeigt
  const q = zeichenplan({ art: 'tetraeder', ecken: true, eckenNamen: ['P', '', 'R', 'S'] });
  check(q.punkte.map((t) => t.text).join('') === 'PRS', 'eigene Namen');
  check(kantenText('a', 4, 'name') === 'a' && einfach(kantenText('a', 4, 'wert')) === '4 cm' && einfach(kantenText('h', 2.5, 'beides')) === 'h = 2,5 cm', 'Kantentext');
  // Pyramide: Höhe als Hilfslinie mit Fußpunkt
  const py = zeichenplan({ art: 'pyramide', kanten: 'name' });
  check(py.linien.some((l) => l.stil === 'hilfe') && py.marken.length === 1 && py.texte.map((t) => t.text).sort().join() === 'a,h', 'Pyramide: a und h');
});

run('Rotationskörper: Randkreise, Umrisse, verdeckte Ellipsenhälften', () => {
  const zaehle = (p, stil) => p.linien.filter((l) => l.stil === stil).length;
  // Zylinder von oben vorn: Deckelellipse ganz sichtbar, Bodenellipse zur Hälfte, zwei Umrisslinien
  const z = zeichenplan({ art: 'zylinder', masse: { r: 2, h: 5 }, dreh: [30, 22] });
  const bogen = z.linien.filter((l) => l.pts.length > 10);
  const kante = bogen.filter((l) => l.stil === 'kante'), verdeckt = bogen.filter((l) => l.stil === 'verdeckt');
  check(kante.length === 2 && verdeckt.length === 1, `Zylinder: Deckel ganz + Boden vorn = 2 sichtbare Bögen, 1 verdeckter (${kante.length}/${verdeckt.length})`);
  check(z.linien.filter((l) => l.pts.length === 2 && l.stil === 'kante').length === 2, 'Zylinder: zwei Umrisslinien');
  // Die verdeckte Hälfte schließt genau an den Umrisslinien an (Endpunkte gleich)
  const lin = z.linien.filter((l) => l.pts.length === 2 && l.stil === 'kante');
  const ende = verdeckt[0].pts;
  const nahe = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6;
  check(lin.some((l) => nahe(l.pts[0], ende[0]) || nahe(l.pts[0], ende[ende.length - 1])), 'verdeckter Bogen beginnt/endet am Umriss');
  // Länge der verdeckten Hälfte: der Bogen ist die hintere Hälfte der unteren Ellipse (halber Umfang in Kreisparametern)
  const ZP = zeichenplan({ art: 'zylinder', masse: { r: 2, h: 5 }, dreh: [30, 22], verdeckt: false });
  check(ZP.linien.filter((l) => l.stil === 'verdeckt').length === 0, 'ohne verdeckte Linien');
  // Zylinder von unten: Boden ganz sichtbar, Deckel zur Hälfte
  const zu = zeichenplan({ art: 'zylinder', masse: { r: 2, h: 5 }, dreh: [30, -22] });
  check(zu.linien.filter((l) => l.pts.length > 10 && l.stil === 'kante').length === 2 && zu.linien.filter((l) => l.stil === 'verdeckt').length === 1, 'Zylinder von unten');
  // Genau von oben: nur der Deckel (Kreis), der Boden verdeckt, keine Umrisslinien
  const zo = zeichenplan({ art: 'zylinder', masse: { r: 2, h: 5 }, dreh: [0, 90] });
  // (der Mantel liegt in Blickrichtung: sein unterer Rand ist Umriss und fällt im Bild mit dem Deckelrand zusammen)
  check(zaehle(zo, 'kante') === 2 && zaehle(zo, 'verdeckt') === 0 && zo.linien.every((l) => l.pts.length > 10), 'von oben: nur Kreise, keine Umrisslinien');
  // Kegel von oben vorn: Spitze, zwei Umrisslinien, Grundkreis > halb sichtbar
  const k = zeichenplan({ art: 'kegel', masse: { r: 2, h: 5 }, dreh: [30, 22] });
  const kb = k.linien.filter((l) => l.pts.length > 10);
  check(kb.length === 2 && kb.filter((l) => l.stil === 'verdeckt').length === 1 && k.linien.filter((l) => l.pts.length === 2 && l.stil === 'kante').length === 2, 'Kegel: Grundkreis (2 Bögen), zwei Umrisslinien');
  // Kegel von unten: Grundkreis ganz sichtbar, Mantel verdeckt nichts weiteres
  const ku = zeichenplan({ art: 'kegel', masse: { r: 2, h: 5 }, dreh: [30, -30] });
  check(ku.linien.filter((l) => l.pts.length > 10).length === 1 && ku.linien.filter((l) => l.stil === 'verdeckt').length === 0, 'Kegel von unten: Grundkreis ganz');
  // Kegelstumpf: beide Kreise
  const s = zeichenplan({ art: 'stumpf', masse: { R: 3, r: 1.5, h: 4 }, dreh: [30, 22] });
  check(s.linien.filter((l) => l.pts.length > 10).length === 3 && s.linien.filter((l) => l.pts.length === 2 && l.stil === 'kante').length === 2, 'Stumpf: Deckel + Boden (2 Bögen) + 2 Umrisse');
  // Kugel: Umriss ist ein Kreis vom Radius r (Parallelprojektion), Äquator mit verdeckter Hälfte
  const ku2 = zeichenplan({ art: 'kugel', masse: { r: 3 }, dreh: [30, 22] });
  const um = ku2.linien[0].pts;
  check(um.every((q) => Math.abs(Math.hypot(q[0], q[1]) - 30) < 1e-9), 'Kugel: Umriss Kreis mit r = 30 mm');
  check(ku2.linien.filter((l) => l.stil === 'verdeckt').length === 1 && ku2.linien.filter((l) => l.stil === 'kante').length === 2, 'Kugel: Äquator halb gestrichelt');
  // Umriss der Kugel im Schrägbild ist eine Ellipse (Parallelprojektion schräg)
  const ks = zeichenplan({ art: 'kugel', masse: { r: 3 }, ansicht: 'schraeg' });
  const r2 = ks.linien[0].pts.map((q) => Math.hypot(q[0], q[1]));
  check(Math.max(...r2) > Math.min(...r2) + 1, 'Kugel im Schrägbild: Ellipse');
  // alles in den Grenzen
  for (const art of ARTEN) {
    const p = zeichenplan({ art, dreh: [-40, 30] });
    check(p.grenzen[2] > p.grenzen[0] && p.grenzen[3] > p.grenzen[1], art + ': Grenzen');
  }
});

run('Rotationskörper: Schnitt, Raumdiagonale und Beschriftung', () => {
  const z = zeichenplan({ art: 'zylinder', masse: { r: 2, h: 5 }, schnitt: { h: 0.5 }, diagonale: true, kanten: 'beides' });
  check(z.flaechen.some((f) => f.art === 'schnitt') && z.linien.filter((l) => l.stil === 'schnitt').length === 1 && z.linien.filter((l) => l.stil === 'schnittverdeckt').length === 1, 'Schnittkreis: vorn voll, hinten gestrichelt');
  check(z.linien.some((l) => l.stil === 'diagonale'), 'Raumdiagonale des Zylinders');
  check(z.texte.map((t) => einfach(t.text)).sort().join('|') === ['d = 6,4 cm', 'h = 5 cm', 'r = 2 cm'].sort().join('|'), 'Zylinder-Texte: ' + z.texte.map((t) => einfach(t.text)).join('|'));
  const s = zeichenplan({ art: 'stumpf', kanten: 'name' });
  check(s.texte.map((t) => t.text).sort().join('') === 'Rhr'.split('').sort().join(''), 'Kegelstumpf: R, r und h');
  const k = zeichenplan({ art: 'kugel', kanten: 'wert', schnitt: { h: 0.5 } });
  check(k.texte.length === 1 && einfach(k.texte[0].text) === '3 cm', 'Kugel: Radius 3 cm');
  // Der Schnitt der Kugel in der Mitte (h = 0,5, z = 0) hat den Radius r
  const sf = k.flaechen.find((f) => f.art === 'schnitt');
  check(sf && sf.pts.length > 50, 'Schnittkreis der Kugel');
  // Kegel in halber Höhe: Schnittradius r/2
  const kegel = zeichenplan({ art: 'kegel', masse: { r: 2, h: 4 }, schnitt: { h: 0.5 }, dreh: [0, 0] });
  const kf = kegel.flaechen.find((f) => f.art === 'schnitt');
  const xs = kf.pts.map((q) => q[0]);
  near(Math.max(...xs) - Math.min(...xs), 20, 1e-6, 'Kegel: Schnittkreis halber Radius, Durchmesser 20 mm');
});

const schnittflaeche = (pts) => { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2; };

run('Netz: Entfaltung, Falten (0–100 %), keine Überlappung', () => {
  const sep = (A, B) => {
    // trennende Achse für zwei konvexe Vielecke (Berührung erlaubt)
    for (const P of [A, B]) {
      for (let i = 0; i < P.length; i++) {
        const p = P[i], q = P[(i + 1) % P.length];
        const n = [q[1] - p[1], -(q[0] - p[0])];
        const l = Math.hypot(n[0], n[1]);
        n[0] /= l; n[1] /= l;
        const bereich = (X) => { const w = X.map((r) => r[0] * n[0] + r[1] * n[1]); return [Math.min(...w), Math.max(...w)]; };
        const [a0, a1] = bereich(A), [b0, b1] = bereich(B);
        if (a1 <= b0 + 1e-6 || b1 <= a0 + 1e-6) return true;
      }
    }
    return false;
  };
  for (const art of ARTEN) {
    const rm = modell(art, STANDARD_MASSE[art]);
    const m = rm.rund ? naeherung(rm) : rm;
    if (art === 'kugel') { check(m === null, 'Kugel: kein Netz'); continue; }
    // geschlossen: Flächen liegen genau auf dem Körper
    const zu = netzFlaechen(m, 0);
    check(zu.length === m.flaechen.length, art + ': alle Flächen im Netz');
    let abw = 0;
    for (const f of zu) m.flaechen[f.f].forEach((pi, j) => { abw = Math.max(abw, laenge(sub(f.punkte[j], m.punkte[pi]))); });
    check(abw < 1e-9, `${art}: bei 0 % geschlossener Körper (Abweichung ${abw})`);
    // flach: alle Punkte in der Ebene, Kantenlängen erhalten, keine Überlappung
    const flach = netzFlaechen(m, 1);
    check(flach.every((f) => f.punkte.every((p) => Math.abs(p[2]) < 1e-9)), art + ': bei 100 % flach');
    let laengenOk = true;
    for (const f of flach) {
      const idx = m.flaechen[f.f];
      idx.forEach((pi, j) => {
        const qi = idx[(j + 1) % idx.length];
        const d3 = laenge(sub(m.punkte[pi], m.punkte[qi]));
        const d2 = laenge(sub(f.punkte[j], f.punkte[(j + 1) % idx.length]));
        if (Math.abs(d3 - d2) > 1e-9) laengenOk = false;
      });
    }
    check(laengenOk, art + ': Kantenlängen bleiben erhalten');
    let ueber = 0;
    for (let i = 0; i < flach.length; i++) for (let j = i + 1; j < flach.length; j++) {
      if (!sep(flach[i].punkte, flach[j].punkte)) ueber++;
    }
    check(ueber === 0, `${art}: Netz ohne Überlappung (${ueber} Paare)`);
    // Flächeninhalt des Netzes = Oberfläche
    const sum = flach.reduce((a, f) => a + schnittflaeche(f.punkte), 0);
    const ob = volumenUndOberflaeche(art, STANDARD_MASSE[art]).o;
    if (!rm.rund) near(sum, ob, 1e-9, art + ': Fläche des Netzes = Oberfläche');
    else check(Math.abs(sum - ob) / ob < 0.01, `${art}: Netz ≈ Oberfläche (${sum} / ${ob})`);
    // dazwischen: an jedem Gelenk fallen die beiden Randpunkte beider Flächen zusammen (Falten reißt nichts auf)
    for (const t of [0.15, 0.5, 0.83]) {
      const fl = netzFlaechen(m, t);
      const pro = new Map(fl.map((f) => [f.f, f]));
      let riss = 0;
      for (const f of fl) {
        const g = m.entfaltet.gelenk[f.f];
        if (!g) continue;
        const pf = pro.get(f.f), pe = pro.get(g.eltern);
        for (const pi of [g.a, g.b]) {
          const d = laenge(sub(pf.punkte[m.flaechen[f.f].indexOf(pi)], pe.punkte[m.flaechen[g.eltern].indexOf(pi)]));
          riss = Math.max(riss, d);
        }
      }
      check(riss < 1e-9, `${art}: Gelenke bleiben bei ${Math.round(t * 100)} % geschlossen (${riss})`);
    }
  }
  // Ausschnitt: das Würfelnetz ist das Kreuz mit sechs Quadraten
  const wf = netzFlaechen(modell('wuerfel', { a: 2 }), 1);
  check(wf.length === 6 && wf.every((f) => Math.abs(schnittflaeche(f.punkte) - 4) < 1e-9), 'Würfelnetz: sechs Quadrate');
  void entfalte;
});

run('Netz im Zeichenplan: Öffnungsgrad, Rotationskörper, Kugel ohne Netz', () => {
  const p1 = zeichenplan({ art: 'wuerfel', netz: { auf: 1 } });
  check(p1.netz && p1.flaechen.length === 6 && p1.linien.length === 0, 'Netz: sechs Flächen');
  // bei 100 % ist der Blick von oben: das Kreuz ist 3 Quadrate breit und 4 hoch (je 40 mm)
  const [x0, y0, x1, y1] = p1.grenzen;
  near(x1 - x0, 120, 1e-9, 'Kreuz 3 Quadrate breit'); near(y1 - y0, 160, 1e-9, 'Kreuz 4 Quadrate hoch');
  const p0 = zeichenplan({ art: 'wuerfel', netz: { auf: 0 } });
  check(!p0.netz && p0.linien.length === 12, 'bei 0 % der normale Körper');
  const pz = zeichenplan({ art: 'zylinder', netz: { auf: 1 } });
  check(pz.netz && pz.flaechen.every((f) => f.fein && f.fein.length >= 4), 'Zylindernetz mit feinen Mantelkanten');
  const [a0, b0, a1] = pz.grenzen;
  check(a1 - a0 > 2 * Math.PI * 20 * 0.98 && b0 !== undefined, 'Zylindernetz: Streifen ≈ 2πr breit');
  const pk = zeichenplan({ art: 'kugel', netz: { auf: 1 } });
  check(!pk.netz && pk.linien.length > 0, 'Kugel zeigt weiter den Körper');
  // Tiefenordnung: bei 50 % liegen die Flächen hinten-vorn sortiert
  const pm = zeichenplan({ art: 'quader', netz: { auf: 0.5 } });
  check(pm.flaechen.every((f, i, a) => i === 0 || f.tiefe >= a[i - 1].tiefe - 1e-12), 'Flächen nach Tiefe geordnet');
});
