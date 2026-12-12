// pdfimport.test.mjs – Tests des Pakets PDF-Import (F16): Blattgröße (A4 exakt), Renderauflösung und -grenzen,
// Seitenaufbau (gesperrtes Bild in Originalgröße), eine Operation = ein Rückgängig-Schritt, Fehlerarten, Dateierkennung.
import { run, check, near } from './harness.mjs';
import {
  blattMm, renderMasse, istPdf, grundname, seitenName, blattObjekt, blattSeite, importOperation, fehlerArt,
  DPI, MAX_KANTE_PX, MAX_FLAECHE_PX,
} from '../js/kern/pdfseiten.js';
import { anwenden } from '../js/modell/operationen.js';
import { neuesDokument } from '../js/modell/dokument.js';
import { bildKennungen } from '../js/modell/format.js';
import { grenzen } from '../js/modell/objekte.js';
import '../js/modell/typen-bild.js';

run('pdfimport: Blattgröße rundet Normformate auf genaue Maße', () => {
  const a4 = blattMm(595.276, 841.89);
  check(a4[0] === 210 && a4[1] === 297, 'A4 genau: ' + a4);
  const a4k = blattMm(595, 842);
  check(a4k[0] === 210 && a4k[1] === 297, 'A4 (595 × 842 pt) ebenfalls 210 × 297');
  const quer = blattMm(841.89, 595.276);
  check(quer[0] === 297 && quer[1] === 210, 'A4 quer');
  const a3 = blattMm(841.89, 1190.55);
  check(a3[0] === 297 && a3[1] === 420, 'A3');
  const a5 = blattMm(419.53, 595.28);
  check(a5[0] === 148 && a5[1] === 210, 'A5');
  const andere = blattMm(612, 792);     // Letter
  check(andere[0] === 215.9 && andere[1] === 279.4, 'Letter auf 0,1 mm: ' + andere);
});

run('pdfimport: Renderauflösung 200 dpi, begrenzt bei großen Blättern', () => {
  const m = renderMasse(595.276, 841.89);
  near(m.skala, DPI / 72, 1e-12, 'Pixel je Punkt');
  check(m.pxB === 1654 && m.pxH === 2339, `A4 bei 200 dpi: ${m.pxB} × ${m.pxH}`);
  check(m.mmB === 210 && m.mmH === 297, 'Blatt in mm');
  // Plakat 1 m × 1,5 m: Kante und Fläche bleiben in den Grenzen
  const g = renderMasse(2835, 4252);
  check(Math.max(g.pxB, g.pxH) <= MAX_KANTE_PX, 'Kante begrenzt: ' + g.pxH);
  check(g.pxB * g.pxH <= MAX_FLAECHE_PX * 1.001, 'Fläche begrenzt');
  check(Math.abs(g.pxB / g.pxH - 2835 / 4252) < 0.002, 'Seitenverhältnis bleibt');
  const winzig = renderMasse(1, 1);
  check(winzig.pxB >= 1 && winzig.pxH >= 1, 'nie 0 Pixel');
});

run('pdfimport: Dateierkennung und Namen', () => {
  check(istPdf({ type: 'application/pdf', name: 'a.bin' }), 'nach Typ');
  check(istPdf({ type: '', name: 'Blatt.PDF' }), 'nach Endung ohne Typ');
  check(istPdf({ type: 'application/octet-stream', name: 'blatt.pdf' }), 'octet-stream mit Endung');
  check(!istPdf({ type: 'image/png', name: 'bild.pdf' }), 'Bild bleibt Bild');
  check(!istPdf({ type: '', name: 'foto.jpg' }) && !istPdf(null), 'kein PDF');
  check(grundname('Arbeitsblatt Strahlensatz.pdf') === 'Arbeitsblatt Strahlensatz', 'Endung weg');
  check(seitenName('Blatt.pdf', 2, 5) === 'Blatt (2/5)', 'mehrere Seiten');
  check(seitenName('Blatt.pdf', 1, 1) === 'Blatt', 'eine Seite');
  check(seitenName('', 1, 3) === undefined, 'ohne Namen');
});

run('pdfimport: Blatt = gesperrtes Bild in Originalgröße', () => {
  const o = blattObjekt('babc', 210, 297);
  check(o.typ === 'bild' && o.gesperrt === true && o.quelle === 'babc', 'Typ, gesperrt, Quelle');
  check(o.x === 0 && o.y === 0 && o.b === 210 && o.h === 297, 'A4 bei (0|0), 210 × 297 mm');
  const g = grenzen(o);
  near(g[2] - g[0], 210, 0.02, 'Breite der Grenzen');
  near(g[3] - g[1], 297, 0.02, 'Höhe der Grenzen');
  const s = blattSeite({ kennung: 'babc', mmB: 210, mmH: 297 }, 'Blatt (1/2)');
  check(s.papier === 'leer' && s.tafel === 'weiss' && s.name === 'Blatt (1/2)' && s.objekte.length === 1, 'Seite');
  check(blattSeite({ kennung: 'x', mmB: 1, mmH: 1 }, undefined).name === undefined, 'ohne Namen kein Feld');
});

run('pdfimport: eine Operation, ein Rückgängig-Schritt, Bilder im Dokument', () => {
  const dok = neuesDokument('t');
  const ersteId = dok.seiten[0].id;
  const { seiten, op } = importOperation([
    { kennung: 'b1', mmB: 210, mmH: 297 }, { kennung: 'b2', mmB: 297, mmH: 210 },
  ], 1, 'Blatt.pdf');
  check(seiten.length === 2 && op.art === 'gruppe' && op.ops.length === 2, 'Gruppe mit zwei Seiten');
  const umkehr = anwenden(dok, op);
  check(dok.seiten.length === 3 && dok.seiten[0].id === ersteId, 'zwei neue Seiten hinter der ersten');
  check(dok.seiten[1].name === 'Blatt (1/2)' && dok.seiten[2].name === 'Blatt (2/2)', 'Namen');
  check(dok.seiten[2].objekte[0].b === 297 && dok.seiten[2].objekte[0].h === 210, 'Querblatt');
  const k = bildKennungen(dok);
  check(k.length === 2 && k.includes('b1') && k.includes('b2'), 'Bildkennungen im Dokument');
  anwenden(dok, umkehr);
  check(dok.seiten.length === 1 && dok.seiten[0].id === ersteId, 'Umkehr nimmt beide Seiten in einem Schritt zurück');
});

run('pdfimport: Fehlerarten von pdf.js', () => {
  check(fehlerArt({ name: 'PasswordException', message: 'No password given' }) === 'passwort', 'Passwort');
  check(fehlerArt({ name: 'Error', message: 'Incorrect Password' }) === 'passwort', 'Passwort nach Text');
  check(fehlerArt({ name: 'InvalidPDFException', message: 'Invalid PDF structure.' }) === 'kaputt', 'beschädigt');
  check(fehlerArt({ name: 'FormatError', message: 'x' }) === 'kaputt', 'Formatfehler');
  check(fehlerArt({ name: 'MissingPDFException', message: 'Missing PDF' }) === 'kaputt', 'fehlt');
  check(fehlerArt({ name: 'AbortError', message: 'abgebrochen' }) === 'abbruch', 'Abbruch');
  check(fehlerArt({ name: 'RenderingCancelledException', message: 'x' }) === 'abbruch', 'Render-Abbruch');
  check(fehlerArt(new Error('irgendwas')) === 'sonst', 'sonst');
  check(fehlerArt(null) === 'sonst', 'null');
});
