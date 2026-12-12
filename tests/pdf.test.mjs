// pdf.test.mjs – eigener PDF-Schreiber (Querverweise, Stromlängen, Text-Kodierung), Aufzeichnungs-Kontext
// (Pfade, Bögen, Strichmuster, Deckkraft, Text, Rasterbedarf), Blattlage und Seitenwahl.
import { run, check, near } from './harness.mjs';
import { PdfDokument, pruefePdf, kodiereWinAnsi, istWinAnsi, infoText, zahl, latin1 } from '../js/export/pdf.js';
import { pdfKontext, leseFarbe, leseSchrift, textStuecke, blattLage, jpegInfo, skaliereSchrift, mal } from '../js/export/pdf-zeichner.js';
import { seitenAusText, dateiStamm, begrenzterFaktor, MAX_KANTE } from '../js/export/png.js';

async function alsText(pdf, opt) {
  const b = await pdf.bytes(opt);
  return { b, p: pruefePdf(b) };
}

/// führt eine asynchrone Prüfung im Takt der übrigen (synchronen) Tests aus
function warte(p) {
  let fertig = false, fehler = null, wert;
  p.then((v) => { wert = v; fertig = true; }, (e) => { fehler = e; fertig = true; });
  if (typeof drainMicrotasks === 'function') drainMicrotasks();
  if (!fertig) throw new Error('nicht fertig geworden');
  if (fehler) throw fehler;
  return wert;
}

run('PDF: Gerüst, Querverweise und Stromlängen', () => {
  const pdf = new PdfDokument({ titel: 'Übung Ω', erzeuger: 'Geotafel 0.4.0', datum: new Date(Date.UTC(2026, 11, 12, 8, 30, 0)) });
  const s1 = pdf.neueSeite(595.28, 841.89);
  s1.inhalt.push('0 0 1 RG 2 w 10 10 m 100 100 l S');
  const f = pdf.schrift('fett');
  s1.inhalt.push(`BT /${f} 12 Tf 50 700 Td ${kodiereWinAnsi('Größe (Ä) 5 €')} Tj ET`);
  const s2 = pdf.neueSeite(841.89, 595.28);
  s2.inhalt.push(`/${pdf.zustand(1, 0.5)} gs 1 0 0 rg 0 0 100 50 re f`);
  const bild = pdf.bild({ breite: 2, hoehe: 1, farbraum: 'DeviceRGB', bits: 8, filter: null, daten: new Uint8Array([255, 0, 0, 0, 0, 255]) });
  s2.inhalt.push(`q 20 0 0 10 5 5 cm /${bild} Do Q`);
  const { p } = warte(alsText(pdf));
  check(p.ok, 'gültig: ' + p.fehler.join('; '));
  check(p.seiten === 2, 'zwei Seiten');
  check(p.text.includes('/MediaBox [0 0 595.28 841.89]') && p.text.includes('/MediaBox [0 0 841.89 595.28]'), 'Formate hoch und quer');
  check(p.text.includes('/BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding'), 'Standardschrift mit WinAnsi');
  check(p.text.includes('/Producer (Geotafel 0.4.0)') && p.text.includes('/Creator (Geotafel 0.4.0)'), 'Producer und Creator');
  check(p.text.includes('/Title <FEFF00DC'), 'Titel mit Umlaut als UTF-16');
  check(p.text.includes('/CreationDate (D:20261212083000Z)'), 'Datum');
  check(p.text.includes('/ExtGState << /GS1 << /Type /ExtGState /CA 1 /ca 0.5 >> >>'), 'Deckkraft');
  check(p.text.includes('/Subtype /Image /Width 2 /Height 1 /ColorSpace /DeviceRGB /BitsPerComponent 8'), 'Bild');
  const inhalt = p.stroeme.map((s) => String.fromCharCode(...s.daten)).join('\n');
  check(inhalt.includes('10 10 m 100 100 l S'), 'Pfad im Inhalt');
  check(inhalt.includes('(Gr\\366\\337e \\(\\304\\) 5 \\200)'), 'Text kodiert: ' + inhalt.slice(0, 200));
  check(/^%PDF-1\.4\n%[\x80-\xff]{4}\n/.test(p.text), 'Kopf mit Binärkommentar');
});

run('PDF: Prüfer erkennt Fehler', () => {
  const pdf = new PdfDokument({ erzeuger: 'Geotafel' });
  pdf.neueSeite(100, 100).inhalt.push('0 0 m 10 10 l S');
  const { b } = warte(alsText(pdf));
  const kaputt = b.slice();
  // eine Ziffer der ersten Lage verfälschen
  const t = String.fromCharCode(...kaputt);
  const i = t.indexOf('xref\n0 ') + t.slice(t.indexOf('xref\n0 ')).indexOf('\r\n') + 2 + 20 + 9;
  kaputt[i] = kaputt[i] === 0x30 ? 0x31 : 0x30;
  check(!pruefePdf(kaputt).ok, 'falsche Lage erkannt');
  const t2 = String.fromCharCode(...b).replace(/\/Length (\d+)/, (m, n) => '/Length ' + (Number(n) + 1));
  check(!pruefePdf(latin1(t2)).ok, 'falsche Stromlänge erkannt');
});

run('PDF: Pressen über eine Funktion', () => {
  const pdf = new PdfDokument({ erzeuger: 'Geotafel' });
  pdf.neueSeite(100, 100).inhalt.push('0 0 m 10 10 l S');
  const { p } = warte(alsText(pdf, { pressen: async (x) => x.slice().reverse() }));
  check(p.ok && p.text.includes('/Filter /FlateDecode /Length'), 'Inhaltsstrom mit Filter');
});

run('PDF: Text-Kodierung WinAnsi', () => {
  check(kodiereWinAnsi('a(b)c\\') === '(a\\(b\\)c\\\\)', 'Klammern und Rückstrich');
  check(kodiereWinAnsi('°±²µ·½') === '(\\260\\261\\262\\265\\267\\275)', 'Latin-1-Zeichen oktal');
  check(kodiereWinAnsi('„–—…') === '(\\204\\226\\227\\205)', 'Plätze 0x80 … 0x9F');
  check(kodiereWinAnsi('3 − 2') === '(3 \\226 2)', 'Minuszeichen als Halbgeviertstrich');
  check(kodiereWinAnsi('1 000') === '(1 000)', 'schmales Leerzeichen');
  check(kodiereWinAnsi('α') === '(?)', 'unbekanntes Zeichen');
  check(istWinAnsi('é') && istWinAnsi('€') && !istWinAnsi('α') && !istWinAnsi('Ω') && !istWinAnsi('①') && !istWinAnsi('φ'), 'istWinAnsi');
  check(infoText('Tafel 1') === '(Tafel 1)' && infoText('a(b)') === '(a\\(b\\))', 'Info ASCII');
  check(infoText('é') === '<FEFF00E9>', 'Info UTF-16');
  check(zahl(1.23456) === '1.235' && zahl(-0.0001) === '0' && zahl(2) === '2' && zahl(1e-7) === '0' && zahl(12345678.5) === '12345678.5', 'Zahlen');
  const st = textStuecke('α = 37,0°');
  check(st.length === 2 && st[0].text === 'α' && !st[0].ansi && st[1].text === ' = 37,0°' && st[1].ansi, 'Textstücke');
});

run('PDF-Kontext: Pfade und Transformation', () => {
  const pdf = new PdfDokument();
  const seite = pdf.neueSeite(200, 100);
  const ctx = pdfKontext(pdf, seite, { basis: [1, 0, 0, -1, 0, 100] });
  ctx.strokeStyle = '#ff0000';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(10, 10);
  ctx.lineTo(20, 10);
  ctx.stroke();
  check(seite.inhalt.at(-1).includes('1 0 0 RG 2 w 0 J 0 j 10 M\n10 90 m 20 90 l S'), 'Strecke: ' + seite.inhalt.at(-1));
  ctx.save();
  ctx.translate(50, 0);
  ctx.scale(2, 2);
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 1]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(5, 0);
  ctx.stroke();
  ctx.restore();
  const s = seite.inhalt.at(-2);
  check(s.includes('2 w 1 J') && s.includes('[6 2] 0 d') && s.includes('50 100 m 60 100 l S'), 'skaliert: ' + s);
  check(seite.inhalt.includes('q') && seite.inhalt.at(-1) === 'Q', 'save/restore → q/Q');
  ctx.beginPath();
  ctx.arc(100, 50, 10, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 255, 0.5)';
  ctx.fill();
  const k = seite.inhalt.at(-1);
  check((k.match(/ c/g) || []).length === 4 && k.includes(' f Q') && k.includes('/GS1 gs'), 'Vollkreis: vier Kurven, halbdurchsichtig');
  check(k.includes('110 50 m'), 'Kreis beginnt bei Winkel 0');
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(30, 0, 30, 30);
  ctx.strokeStyle = '#000';
  ctx.stroke();
  check(seite.inhalt.at(-1).includes('20 100 30 90 30 70 c'), 'Quadratische Kurve als kubische');
  ctx.beginPath();
  ctx.ellipse(50, 50, 20, 10, 0, 0, Math.PI, false);
  ctx.stroke();
  check((seite.inhalt.at(-1).match(/ c/g) || []).length === 2 && seite.inhalt.at(-1).includes('70 50 m'), 'halbe Ellipse');
  ctx.beginPath();
  ctx.rect(0, 0, 10, 10);
  ctx.clip();
  check(seite.inhalt.at(-1) === '0 100 m 10 100 l 10 90 l 0 90 l h W n', 'Clip');
  check(!ctx.brauchtRaster, 'kein Rasterbedarf');
  const t = ctx.getTransform();
  check(t.a === 1 && t.e === 0, 'getTransform relativ zur Basis');
  check(JSON.stringify(mal([2, 0, 0, 2, 1, 1], [1, 0, 0, 1, 3, 4])) === '[2,0,0,2,7,9]', 'Matrixprodukt');
});

run('PDF-Kontext: Bogen gegen den Uhrzeigersinn und arcTo', () => {
  const pdf = new PdfDokument();
  const seite = pdf.neueSeite(100, 100);
  const ctx = pdfKontext(pdf, seite, { basis: [1, 0, 0, 1, 0, 0] });
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, -Math.PI / 2, true);    // Viertel gegen den Uhrzeigersinn
  ctx.stroke();
  const s = seite.inhalt.at(-1);
  check((s.match(/ c/g) || []).length === 1 && s.includes('10 0 m') && s.includes(' 0 -10 c'), 'Viertelbogen: ' + s);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arcTo(10, 0, 10, 10, 5);
  ctx.stroke();
  const a = seite.inhalt.at(-1);
  check(a.includes('5 0 l') && a.includes(' 10 5 c'), 'arcTo: ' + a);
});

run('PDF-Kontext: Text und Rasterbedarf', () => {
  const pdf = new PdfDokument();
  const seite = pdf.neueSeite(100, 100);
  const ctx = pdfKontext(pdf, seite, {
    basis: [1, 0, 0, -1, 0, 100],
    messen: (font, text) => ({ width: text.length * 5 }),
    helvetica: (g, art, text) => text.length * 4,
    grundlinie: (font, b) => (b === 'top' ? 8 : 0),
    textBild: (text, font, pt) => ({ def: { breite: 8, hoehe: 10, bildmaske: true, daten: new Uint8Array(10) }, links: 0, oben: -8, b: 5, h: 10 }),
  });
  ctx.font = 'italic 600 10px Arial';
  ctx.fillStyle = '#123456';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('ab α', 50, 20);
  const z = seite.inhalt.join('\n');
  check(z.includes('/F1 1 Tf 125 Tz 0 Tr 10 0 0 10 40 72 Tm (ab ) Tj'), 'Text gestreckt und ausgerichtet: ' + z);
  // mit Tintenmaßen: Tz auf die Tintenbreite, linke Tintenkante ausgerichtet, senkrecht auf die Versalhöhe
  const seiteT = pdf.neueSeite(100, 100);
  const ctxT = pdfKontext(pdf, seiteT, {
    basis: [1, 0, 0, -1, 0, 100],
    messen: (font, text) => ({ width: 20, actualBoundingBoxLeft: -1, actualBoundingBoxRight: 19 }),
    helvetica: (g, art, text, tinte) => (tinte ? { breite: 25, links: -2, rechts: 22 } : 25),
    versal: () => 1.1,
  });
  ctxT.font = '10px Arial';
  ctxT.fillText('Ab', 10, 50);
  const zT = seiteT.inhalt.join('\n');
  check(zT.includes(' 1 Tf 90 Tz 0 Tr 10 0 0 11 9.2 50 Tm (Ab) Tj'), 'Tinte und Versalhöhe: ' + zT);
  check(pdf.schriften.get('fettkursiv') === 'F1', 'Schnitt fett kursiv');
  check(z.includes('/Im1 Do') && z.includes('0.071 0.204 0.337 rg'), 'Zeichen ohne WinAnsi als Bildmaske in der Füllfarbe');
  check(pdf.bilder[0].def.bildmaske === true, 'Bildmaske angelegt');
  check(!ctx.brauchtRaster, 'Text braucht kein Raster');
  const g = ctx.createLinearGradient(0, 0, 1, 1);
  g.addColorStop(0, 'red');
  check(ctx.brauchtRaster && ctx.gruende.includes('Verlauf'), 'Verlauf → Rasterseite');
  const ctx2 = pdfKontext(pdf, pdf.neueSeite(10, 10), {});
  ctx2.irgendwas(1, 2);
  check(ctx2.brauchtRaster, 'unbekannter Befehl → Rasterseite');
  const ctx3 = pdfKontext(pdf, pdf.neueSeite(10, 10), {});
  ctx3.filter = 'blur(2px)';
  ctx3.shadowColor = 'red';
  check(ctx3.brauchtRaster && ctx3.gruende.length === 1, 'Filter → Rasterseite, Schattenfarbe allein nicht');
  const ctx4 = pdfKontext(pdf, pdf.neueSeite(10, 10), {});
  ctx4.globalCompositeOperation = 'source-over';
  ctx4.imageSmoothingEnabled = false;
  ctx4.shadowBlur = 0;
  check(!ctx4.brauchtRaster, 'harmlose Einstellungen');
});

run('PDF-Kontext: Bilder mit Zuschnitt', () => {
  const pdf = new PdfDokument();
  const seite = pdf.neueSeite(100, 100);
  const ctx = pdfKontext(pdf, seite, { basis: [1, 0, 0, 1, 0, 0] });
  const img = { naturalWidth: 200, naturalHeight: 100 };
  ctx.drawImage(img, 10, 10, 40, 20);
  ctx.drawImage(img, 100, 0, 100, 100, 0, 0, 10, 10);
  check(pdf.bilder.length === 1 && pdf.bilder[0].def.ausstehend === img, 'ein Bild, einmal angelegt');
  check(seite.inhalt[0] === 'q\n40 0 0 -20 10 30 cm /Im1 Do Q', 'ganzes Bild: ' + seite.inhalt[0]);
  check(seite.inhalt[1].includes('h W n') && seite.inhalt[1].includes('20 0 0 -10 -10 10 cm'), 'Zuschnitt mit Clip: ' + seite.inhalt[1]);
});

run('PDF: Farben, Schriften, Blattlage', () => {
  const f = leseFarbe('#1F5CC6');
  near(f.r, 0x1f / 255, 1e-9, 'Hex rot');
  check(leseFarbe('#abc').b === 0xcc / 255, 'Kurzform');
  check(leseFarbe('rgba(40,90,160,0.20)').a === 0.2, 'rgba');
  check(leseFarbe('rgb(255 0 0 / 50%)').a === 0.5, 'rgb mit Leerzeichen');
  check(leseFarbe('transparent').a === 0 && leseFarbe('salmonpink') === null, 'transparent, unbekannt');
  const s = leseSchrift('italic 600 4.5px -apple-system, sans-serif');
  check(s.groesse === 4.5 && s.art === 'fettkursiv', 'Schrift');
  check(leseSchrift('5px Arial').art === 'normal' && leseSchrift('bold 5px Arial').art === 'fett', 'Schnitte');
  check(skaliereSchrift('600 4.5px Arial', 100) === '600 450px Arial', 'Schrift skalieren');
  const PT = 72 / 25.4;
  const klein = blattLage([0, 0, 100, 50], { format: 'a4hoch', rand: 10, seitenzahl: true });
  near(klein.k, PT, 1e-9, 'kleiner Inhalt in Echtgröße');
  near(klein.breite, 210 * PT, 1e-6, 'A4 breit');
  near(klein.bereich[2] - klein.bereich[0], 190, 1e-6, 'Bereich füllt die Fläche');
  check(klein.nummer && klein.nummer[0] === klein.breite / 2, 'Seitenzahl mittig');
  const gross = blattLage([0, 0, 600, 200], { format: 'a4quer', rand: 10, seitenzahl: false });
  near(gross.k, (297 - 20) * PT / 600, 1e-9, 'großer Inhalt eingepasst');
  check(gross.nummer === null, 'ohne Seitenzahl');
  const passend = blattLage([10, 20, 110, 70], { format: 'passend', rand: 0, seitenzahl: false });
  near(passend.breite, 100 * PT, 1e-6, 'passend: Breite');
  near(passend.hoehe, 50 * PT, 1e-6, 'passend: Höhe');
  check(passend.bereich.every((v, i) => Math.abs(v - [10, 20, 110, 70][i]) < 1e-9), 'passend: Bereich = Inhalt');
  near(passend.massstab, PT / 0.75, 1e-9, 'Maßstab in CSS-Pixeln je mm');
});

run('PDF: JPEG-Kopf, Seitenwahl, Dateiname, Größengrenze', () => {
  const j = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0x01, 0x2c, 0x02, 0x58, 3, 0, 0, 0]);
  const i = jpegInfo(j);
  check(i && i.breite === 600 && i.hoehe === 300 && i.komponenten === 3, 'SOF0 gelesen');
  check(jpegInfo(new Uint8Array([1, 2, 3])) === null, 'kein JPEG');
  check(JSON.stringify(seitenAusText('1-3, 5', 6)) === '[0,1,2,4]', 'Bereich und Einzelseite');
  check(JSON.stringify(seitenAusText('5-2;9 x 2', 6)) === '[1,2,3,4]', 'umgekehrt, außerhalb, Unsinn');
  check(seitenAusText('', 3).length === 0, 'leer');
  check(dateiStamm('a/b: c?') === 'a-b- c-' && dateiStamm('  ') === 'Tafel', 'Dateiname');
  const f = begrenzterFaktor([0, 0, 3000, 100], 3.78, 4);
  check(3000 * 3.78 * f <= MAX_KANTE + 1e-6, 'höchstens 8192 px');
  const g = begrenzterFaktor([0, 0, 1000, 1000], 3.78, 4);
  check(1000 * 3.78 * g * 1000 * 3.78 * g <= 16777216 + 1, 'Fläche begrenzt');
});
