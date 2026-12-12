// pdf.js – kleiner eigener PDF-Schreiber (PDF 1.4) und ein Prüfer für die Tests. Ohne DOM, ohne fremde Pakete.
//
//   const pdf = new PdfDokument({ titel, erzeuger: 'Geotafel 0.4.0' });
//   const s = pdf.neueSeite(595.28, 841.89);          // Größe in pt (1 pt = 1/72 Zoll), Ursprung links unten
//   s.inhalt.push('0 0 1 rg 10 10 100 50 re f');      // Inhaltsbefehle (nur ASCII)
//   const f = pdf.schrift('normal');                  // 'normal' | 'fett' | 'kursiv' | 'fettkursiv' → Name /F1 …
//   const g = pdf.zustand(1, 0.5);                    // Deckkraft Strich, Füllung → Name /GS1 …
//   const b = pdf.bild({ breite, hoehe, farbraum, bits, filter, daten, maske?, bildmaske? }) → Name /Im1 …
//   const bytes = await pdf.bytes({ pressen });       // pressen(Uint8Array) → Promise<Uint8Array> (zlib), wahlweise
//
// Schriften: die Standardschriften Helvetica (vier Schnitte) mit WinAnsiEncoding – sie müssen nicht eingebettet
// werden. Text wird mit kodiereWinAnsi() in einen PDF-Text übersetzt; Zeichen außerhalb von WinAnsi meldet
// istWinAnsi() (die zeichnet der PDF-Kontext als Bild, siehe pdf-zeichner.js).

const SCHRIFTEN = {
  normal: 'Helvetica',
  fett: 'Helvetica-Bold',
  kursiv: 'Helvetica-Oblique',
  fettkursiv: 'Helvetica-BoldOblique',
};

// WinAnsi (Windows-1252): die Plätze 0x80 … 0x9F, die von Latin-1 abweichen
const WIN_ANSI_EXTRA = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88,
  0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93,
  0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b,
  0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
};

// Zeichen, die es in WinAnsi nicht gibt, die aber gleich aussehen: Minus, schmale und feste Leerzeichen
const ERSATZ = {
  0x2212: 0x96, 0x2009: 0x20, 0x200a: 0x20, 0x202f: 0x20, 0x2007: 0x20, 0x2008: 0x20, 0x2002: 0x20, 0x2003: 0x20,
  0x2011: 0x2d, 0x2010: 0x2d,
};

/// Byte in WinAnsi zu einem Unicode-Zeichen oder -1
export function winAnsiByte(c) {
  if (c >= 0x20 && c <= 0x7e) return c;
  if (c >= 0xa0 && c <= 0xff) return c;
  if (c in WIN_ANSI_EXTRA) return WIN_ANSI_EXTRA[c];
  if (c in ERSATZ) return ERSATZ[c];
  return -1;
}

/// true, wenn sich das Zeichen (ein Codepunkt als Zeichenkette) mit WinAnsi schreiben lässt
export function istWinAnsi(zeichen) {
  return winAnsiByte(zeichen.codePointAt(0)) >= 0;
}

/// Text → PDF-Zeichenkette in runden Klammern (WinAnsi; Bytes ab 0x80 als Oktalfolge, Klammern und \ geschützt).
/// Zeichen ohne WinAnsi-Platz werden zu „?“ (der PDF-Kontext trennt sie vorher heraus).
export function kodiereWinAnsi(text) {
  let s = '(';
  for (const z of String(text)) {
    let b = winAnsiByte(z.codePointAt(0));
    if (b < 0) b = 0x3f;
    if (b === 0x28 || b === 0x29 || b === 0x5c) s += '\\' + String.fromCharCode(b);
    else if (b < 0x80) s += String.fromCharCode(b);
    else s += '\\' + b.toString(8).padStart(3, '0');
  }
  return s + ')';
}

/// Text für das Info-Verzeichnis: ASCII in Klammern, sonst UTF-16BE mit BOM als Hexfolge
export function infoText(text) {
  const s = String(text);
  if (/^[\x20-\x7e]*$/.test(s)) return '(' + s.replace(/[()\\]/g, (m) => '\\' + m) + ')';
  let h = '<FEFF';
  for (let i = 0; i < s.length; i++) h += s.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase();
  return h + '>';
}

/// Zahl für den Inhaltsstrom: höchstens 3 Nachkommastellen, kein Exponent, kein „-0“
export function zahl(v) {
  if (!Number.isFinite(v)) return '0';
  const r = Math.round(v * 1000) / 1000;
  if (r === 0) return '0';
  let s = r.toFixed(3);
  s = s.replace(/\.?0+$/, '');
  return s;
}

/// Zeichenkette (nur Zeichen < 256) → Bytes
export function latin1(text) {
  const b = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) b[i] = text.charCodeAt(i) & 0xff;
  return b;
}

function datumPdf(d = new Date()) {
  const z = (n, l = 2) => String(n).padStart(l, '0');
  return `D:${d.getUTCFullYear()}${z(d.getUTCMonth() + 1)}${z(d.getUTCDate())}${z(d.getUTCHours())}${z(d.getUTCMinutes())}${z(d.getUTCSeconds())}Z`;
}

function zufallHex(n = 16) {
  let s = '';
  for (let i = 0; i < n; i++) s += Math.floor(Math.random() * 256).toString(16).padStart(2, '0');
  return s;
}

export class PdfDokument {
  constructor({ titel = '', erzeuger = 'Geotafel', datum = new Date() } = {}) {
    this.titel = titel;
    this.erzeuger = erzeuger;
    this.datum = datum;
    this.seiten = [];
    this.schriften = new Map();   // art → Name
    this.zustaende = new Map();   // 'CA ca' → { name, CA, ca }
    this.bilder = [];             // { name, def }
  }

  neueSeite(breite, hoehe) {
    const s = { breite, hoehe, inhalt: [] };
    this.seiten.push(s);
    return s;
  }

  schrift(art = 'normal') {
    const a = SCHRIFTEN[art] ? art : 'normal';
    if (!this.schriften.has(a)) this.schriften.set(a, 'F' + (this.schriften.size + 1));
    return this.schriften.get(a);
  }

  zustand(CA = 1, ca = 1) {
    const r = (v) => Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000;
    const schluessel = r(CA) + ' ' + r(ca);
    if (!this.zustaende.has(schluessel)) this.zustaende.set(schluessel, { name: 'GS' + (this.zustaende.size + 1), CA: r(CA), ca: r(ca) });
    return this.zustaende.get(schluessel).name;
  }

  /// def: { breite, hoehe, farbraum ('DeviceRGB' | 'DeviceGray'), bits (8 | 1), filter ('DCTDecode' | 'FlateDecode'
  /// | null), daten: Uint8Array, maske?: def (weiche Maske, DeviceGray), bildmaske?: true (1 Bit, malt mit der Füllfarbe) }
  bild(def) {
    const name = 'Im' + (this.bilder.length + 1);
    this.bilder.push({ name, def });
    return name;
  }

  /// fertiges PDF als Bytes; pressen(bytes) → Promise<Uint8Array> komprimiert die Inhaltsströme (zlib/Flate)
  async bytes({ pressen = null } = {}) {
    const objekte = [];                 // Nummer − 1 → Teile (Zeichenketten und Uint8Array)
    const neu = () => { objekte.push(null); return objekte.length; };
    const setze = (nr, teile) => { objekte[nr - 1] = teile; };

    const katalog = neu(), seitenNr = neu(), info = neu(), ressourcen = neu();
    // Schriften
    const schriftNr = new Map();
    for (const [art, name] of this.schriften) {
      const nr = neu();
      schriftNr.set(name, nr);
      setze(nr, [`<< /Type /Font /Subtype /Type1 /BaseFont /${SCHRIFTEN[art]} /Encoding /WinAnsiEncoding >>`]);
    }
    // Bilder
    const bildNr = new Map();
    const strom = (kopf, daten) => [`<< ${kopf} /Length ${daten.length} >>\nstream\n`, daten, '\nendstream'];
    const legeBildAn = (def) => {
      const nr = neu();
      let kopf = `/Type /XObject /Subtype /Image /Width ${def.breite} /Height ${def.hoehe}`;
      if (def.bildmaske) kopf += ' /ImageMask true /BitsPerComponent 1';
      else kopf += ` /ColorSpace /${def.farbraum || 'DeviceRGB'} /BitsPerComponent ${def.bits || 8}`;
      if (def.filter) kopf += ` /Filter /${def.filter}`;
      if (def.maske) kopf += ` /SMask ${legeBildAn(def.maske)} 0 R`;
      setze(nr, strom(kopf, def.daten));
      return nr;
    };
    for (const b of this.bilder) bildNr.set(b.name, legeBildAn(b.def));
    // gemeinsame Ressourcen aller Seiten
    let res = '<< /ProcSet [/PDF /Text /ImageB /ImageC /ImageI]';
    if (schriftNr.size) res += ' /Font << ' + [...schriftNr].map(([n, nr]) => `/${n} ${nr} 0 R`).join(' ') + ' >>';
    if (this.zustaende.size) res += ' /ExtGState << ' + [...this.zustaende.values()].map((z) => `/${z.name} << /Type /ExtGState /CA ${z.CA} /ca ${z.ca} >>`).join(' ') + ' >>';
    if (bildNr.size) res += ' /XObject << ' + [...bildNr].map(([n, nr]) => `/${n} ${nr} 0 R`).join(' ') + ' >>';
    res += ' >>';
    setze(ressourcen, [res]);
    // Seiten
    const kinder = [];
    for (const s of this.seiten) {
      const seite = neu(), inhalt = neu();
      kinder.push(seite);
      setze(seite, [`<< /Type /Page /Parent ${seitenNr} 0 R /MediaBox [0 0 ${zahl(s.breite)} ${zahl(s.hoehe)}] /Resources ${ressourcen} 0 R /Contents ${inhalt} 0 R >>`]);
      let daten = latin1(s.inhalt.join('\n'));
      let kopf = '';
      if (pressen) {
        try { daten = await pressen(daten); kopf = '/Filter /FlateDecode'; } catch (e) { daten = latin1(s.inhalt.join('\n')); kopf = ''; }
      }
      setze(inhalt, strom(kopf, daten));
    }
    setze(seitenNr, [`<< /Type /Pages /Kids [${kinder.map((n) => n + ' 0 R').join(' ')}] /Count ${kinder.length} >>`]);
    setze(katalog, [`<< /Type /Catalog /Pages ${seitenNr} 0 R >>`]);
    const d = datumPdf(this.datum);
    setze(info, [`<< /Title ${infoText(this.titel)} /Producer ${infoText(this.erzeuger)} /Creator ${infoText(this.erzeuger)} /CreationDate (${d}) /ModDate (${d}) >>`]);

    // zusammensetzen mit Querverweistabelle
    const teile = [];
    let laenge = 0;
    const schreibe = (x) => {
      const b = typeof x === 'string' ? latin1(x) : x;
      teile.push(b);
      laenge += b.length;
    };
    schreibe('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
    const lagen = [];
    objekte.forEach((t, i) => {
      lagen.push(laenge);
      schreibe(`${i + 1} 0 obj\n`);
      for (const x of t) schreibe(x);
      schreibe('\nendobj\n');
    });
    const xref = laenge;
    let tabelle = `xref\n0 ${objekte.length + 1}\n0000000000 65535 f\r\n`;
    for (const l of lagen) tabelle += String(l).padStart(10, '0') + ' 00000 n\r\n';
    schreibe(tabelle);
    const id = zufallHex();
    schreibe(`trailer\n<< /Size ${objekte.length + 1} /Root ${katalog} 0 R /Info ${info} 0 R /ID [<${id}> <${id}>] >>\nstartxref\n${xref}\n%%EOF\n`);
    const aus = new Uint8Array(laenge);
    let p = 0;
    for (const b of teile) { aus.set(b, p); p += b.length; }
    return aus;
  }
}

// MARK: Prüfer (für die Tests)

/// prüft ein PDF: Kopf, Querverweise (jede Lage zeigt auf „n 0 obj“), Stromlängen, Seitenzahl.
/// Liefert { ok, fehler: [Texte], seiten, objekte, stroeme: [{ nr, kopf, daten (Uint8Array) }], info }
export function pruefePdf(bytes) {
  const fehler = [];
  let text = '';
  for (let i = 0; i < bytes.length; i++) text += String.fromCharCode(bytes[i]);
  if (!text.startsWith('%PDF-1.')) fehler.push('Kopf fehlt');
  const sx = text.lastIndexOf('startxref');
  const xref = sx >= 0 ? parseInt(text.slice(sx + 9).trim(), 10) : -1;
  if (!(xref > 0) || text.slice(xref, xref + 4) !== 'xref') fehler.push('startxref zeigt nicht auf xref');
  const lagen = [];
  if (xref > 0) {
    const kopf = /^xref\n(\d+) (\d+)\n/.exec(text.slice(xref));
    if (!kopf) fehler.push('xref-Kopf unlesbar');
    else {
      const anzahl = parseInt(kopf[2], 10);
      let p = xref + kopf[0].length;
      for (let i = 0; i < anzahl; i++) {
        const eintrag = text.slice(p, p + 20);
        if (!/^\d{10} \d{5} [nf]\r\n$/.test(eintrag)) { fehler.push(`xref-Eintrag ${i} hat nicht 20 Byte: ${JSON.stringify(eintrag)}`); break; }
        if (i > 0) lagen.push(parseInt(eintrag.slice(0, 10), 10));
        p += 20;
      }
    }
  }
  lagen.forEach((l, i) => {
    if (!text.startsWith(`${i + 1} 0 obj`, l)) fehler.push(`Objekt ${i + 1}: Lage ${l} zeigt nicht auf „${i + 1} 0 obj“`);
  });
  const stroeme = [];
  const re = /(\d+) 0 obj\n<<((?:(?!endobj)[\s\S])*?)\/Length (\d+) >>\nstream\n/g;
  let m;
  while ((m = re.exec(text))) {
    const start = m.index + m[0].length;
    const len = parseInt(m[3], 10);
    if (text.slice(start + len, start + len + 10) !== '\nendstream') fehler.push(`Objekt ${m[1]}: Stromlänge ${len} passt nicht`);
    stroeme.push({ nr: +m[1], kopf: m[2], daten: bytes.subarray(start, start + len) });
    re.lastIndex = start + len;
  }
  const seitenListe = text.match(/\/Type \/Page\b(?!s)/g) || [];
  const count = /\/Type \/Pages \/Kids \[[^\]]*\] \/Count (\d+)/.exec(text);
  if (!count || +count[1] !== seitenListe.length) fehler.push('Seitenzahl in /Pages passt nicht');
  const tr = /trailer\n<< \/Size (\d+)/.exec(text);
  if (!tr || +tr[1] !== lagen.length + 1) fehler.push('/Size im Trailer passt nicht');
  const info = (/\/Producer (\([^)]*\)|<[^>]*>)/.exec(text) || [])[1] || '';
  return { ok: !fehler.length, fehler, seiten: seitenListe.length, objekte: lagen.length, stroeme, info, text };
}
