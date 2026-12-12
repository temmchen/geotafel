// erzeuge-pdf.mjs – erzeugt die Test-PDFs des Szenarios pdfimport.spec.js (ohne Fremdbibliothek, Standardschrift
// Helvetica ohne Einbettung): arbeitsblatt-2seiten.pdf (Seite 1 A4 hoch, Seite 2 A4 quer) und kaputt.pdf.
// `pdf(seiten)` wird auch vom Szenario benutzt (viele Seiten für den Abbruch).
// Start: node tests/browser/daten/erzeuge-pdf.mjs   (passwort.pdf entsteht daraus mit Ghostscript, siehe unten)
//   gs -q -dNOPAUSE -dBATCH -sDEVICE=pdfwrite -sOwnerPassword=eigner -sUserPassword=geheim \
//      -sOutputFile=passwort.pdf arbeitsblatt-2seiten.pdf
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ORT = dirname(fileURLToPath(import.meta.url));

/// Seite = { b, h (Punkte), inhalt (Inhaltsstrom) } → PDF-Bytes mit korrekter Verweistabelle
export function pdf(seiten) {
  const teile = [];
  const pos = [];
  let laenge = 0;
  const schreibe = (s) => { teile.push(s); laenge += Buffer.byteLength(s, 'latin1'); };
  const objekt = (nr, inhalt) => { pos[nr] = laenge; schreibe(`${nr} 0 obj\n${inhalt}\nendobj\n`); };
  schreibe('%PDF-1.4\n');
  const n = seiten.length;
  const kinder = seiten.map((_, i) => `${4 + i * 2} 0 R`).join(' ');
  objekt(1, '<< /Type /Catalog /Pages 2 0 R >>');
  objekt(2, `<< /Type /Pages /Kids [${kinder}] /Count ${n} >>`);
  objekt(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  seiten.forEach((s, i) => {
    const nr = 4 + i * 2;
    objekt(nr, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${s.b} ${s.h}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${nr + 1} 0 R >>`);
    objekt(nr + 1, `<< /Length ${Buffer.byteLength(s.inhalt, 'latin1')} >>\nstream\n${s.inhalt}\nendstream`);
  });
  const anzahl = 4 + n * 2;
  const xref = laenge;
  let t = `xref\n0 ${anzahl}\n0000000000 65535 f \n`;
  for (let i = 1; i < anzahl; i++) t += String(pos[i]).padStart(10, '0') + ' 00000 n \n';
  schreibe(t + `trailer\n<< /Size ${anzahl} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return Buffer.from(teile.join(''), 'latin1');
}

export const seite1 = {
  b: 595, h: 842,
  inhalt: [
    '0.9 0.2 0.2 rg 56 700 300 80 re f',                               // rotes Rechteck (Farbe, Fläche)
    '0 0 0 RG 2 w 56 500 483 150 re S',                                // Rahmen
    'BT /F1 28 Tf 56 800 Td (Arbeitsblatt 1: Strahlensatz) Tj ET',
    'BT /F1 14 Tf 56 470 Td (Aufgabe 1: Berechne die fehlende Strecke x.) Tj ET',
  ].join('\n'),
};
const seite2 = {
  b: 842, h: 595,
  inhalt: [
    '0.1 0.4 0.8 rg 56 400 200 100 re f',
    'BT /F1 28 Tf 56 540 Td (Arbeitsblatt 2: quer) Tj ET',
    'BT /F1 14 Tf 56 360 Td (Aufgabe 2: Zeichne das Dreieck.) Tj ET',
  ].join('\n'),
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
writeFileSync(join(ORT, 'arbeitsblatt-2seiten.pdf'), pdf([seite1, seite2]));
writeFileSync(join(ORT, 'kaputt.pdf'), Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog\nDas ist keine gueltige PDF-Datei.\n', 'latin1'));
console.log('Test-PDFs geschrieben in ' + ORT);
}
