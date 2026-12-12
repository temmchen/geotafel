// drucken.js – Druckansicht: je Tafelseite ein Druckblatt (A4 hoch oder quer, Ränder) als Bild in hoher Auflösung,
// gedruckt über window.print(). Die Oberfläche blendet css/druck.css beim Drucken aus; die Blätter stehen in
// #gt-druck außerhalb von #app und sind nur im Druck sichtbar.
//
//   druckVorbereiten(k, { format, rand, seiten, papier, raster }) → Promise<aufraeumen()>
//   drucken(k, opt) → Promise (bereitet vor, ruft window.print() und räumt danach auf)
import { inhaltsGrenzen, leinwand, bilderBereit, alsBlob } from './png.js';
import { blattLage, FORMATE } from './pdf-zeichner.js';

const DPI = 300;
const PT_PRO_CSS = 0.75;
let offen = null;     // aufraeumen() der laufenden Druckansicht

/// baut die Druckblätter; liefert eine Funktion, die alles wieder entfernt
export async function druckVorbereiten(k, opt = {}) {
  if (offen) offen();
  const format = FORMATE[opt.format] ? opt.format : 'a4hoch';
  const rand = Number.isFinite(opt.rand) ? Math.max(0, opt.rand) : 10;
  const dok = k.zustand.dok;
  const indizes = (opt.seiten && opt.seiten.length ? opt.seiten : dok.seiten.map((s, i) => i)).filter((i) => dok.seiten[i]);
  const seiten = indizes.map((i) => dok.seiten[i]);
  const papier = opt.papier !== false, raster = papier && opt.raster !== false;
  await bilderBereit(seiten);

  const [pb, ph] = FORMATE[format];
  const huelle = document.createElement('div');
  huelle.id = 'gt-druck';
  huelle.setAttribute('aria-hidden', 'true');
  const urls = [];
  for (const seite of seiten) {
    const lage = blattLage(inhaltsGrenzen(seite, 5), { format, rand, seitenzahl: false });
    const c = leinwand(seite, lage.bereich, lage.massstab, (DPI / 72) * PT_PRO_CSS, { papier, raster, palette: k.einstellungen.palette });
    const url = URL.createObjectURL(await alsBlob(c));
    urls.push(url);
    const blatt = document.createElement('div');
    blatt.className = 'druck-blatt';
    blatt.style.width = (pb - 2 * rand) + 'mm';
    blatt.style.height = (ph - 2 * rand) + 'mm';
    const img = document.createElement('img');
    img.alt = '';
    img.src = url;
    blatt.append(img);
    huelle.append(blatt);
  }
  const stil = document.createElement('style');
  stil.id = 'gt-druck-seite';
  stil.textContent = `@page { size: A4 ${format === 'a4quer' ? 'landscape' : 'portrait'}; margin: ${rand}mm; }`;
  document.head.append(stil);
  document.body.append(huelle);
  document.documentElement.classList.add('gt-drucken');
  await Promise.all(Array.from(huelle.querySelectorAll('img')).map((i) => (i.decode ? i.decode().catch(() => {}) : null)));

  const aufraeumen = () => {
    if (offen !== aufraeumen) return;
    offen = null;
    document.documentElement.classList.remove('gt-drucken');
    huelle.remove();
    stil.remove();
    for (const u of urls) URL.revokeObjectURL(u);
  };
  offen = aufraeumen;
  return aufraeumen;
}

export async function drucken(k, opt = {}) {
  const aufraeumen = await druckVorbereiten(k, opt);
  const danach = () => { window.removeEventListener('afterprint', danach); setTimeout(aufraeumen, 100); };
  window.addEventListener('afterprint', danach);
  window.print();
}
