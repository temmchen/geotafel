// thema.js – Erscheinungsbild der Oberfläche: setzt am <html> data-thema (hell|dunkel, „system“ folgt dem
// Betriebssystem live), data-leiste, data-beamer, data-einfach und die Farbe der Browserleiste (meta theme-color).
// Muster aus eigener App temmchen/fx991.

const LEISTEN = ['oben', 'unten', 'links', 'rechts'];
const BROWSERLEISTE = { hell: '#F3F4F6', dunkel: '#16181C' };

const dunkelAbfrage = (typeof matchMedia !== 'undefined') ? matchMedia('(prefers-color-scheme: dark)') : null;

/// sichtbares Thema zur Einstellung 'system' | 'hell' | 'dunkel'
export function sichtbaresThema(wahl) {
  if (wahl === 'hell' || wahl === 'dunkel') return wahl;
  return (dunkelAbfrage && dunkelAbfrage.matches) ? 'dunkel' : 'hell';
}

function schalter(wurzel, name, an) {
  if (an) wurzel.setAttribute(name, '');
  else wurzel.removeAttribute(name);
}

function browserleiste(thema) {
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  const c = BROWSERLEISTE[thema];
  if (meta.getAttribute('content') !== c) meta.setAttribute('content', c);
}

export function einrichten(k) {
  const wurzel = document.documentElement;

  function anwenden() {
    const e = k.einstellungen;
    const thema = sichtbaresThema(e.thema);
    if (wurzel.dataset.thema !== thema) wurzel.dataset.thema = thema;
    wurzel.dataset.leiste = LEISTEN.includes(e.leiste) ? e.leiste : 'unten';
    schalter(wurzel, 'data-beamer', !!e.beamer);
    schalter(wurzel, 'data-einfach', !!e.einfach);
    schalter(wurzel, 'data-eingeklappt', !!e.leisteEingeklappt);
    browserleiste(thema);
  }

  anwenden();
  k.an('einstellungen', ({ name }) => {
    if (['thema', 'leiste', 'beamer', 'einfach', 'leisteEingeklappt'].includes(name)) anwenden();
  });
  if (dunkelAbfrage) {
    const beiSystem = () => { if (k.einstellungen.thema === 'system' || !k.einstellungen.thema) anwenden(); };
    if (typeof dunkelAbfrage.addEventListener === 'function') dunkelAbfrage.addEventListener('change', beiSystem);
    else if (typeof dunkelAbfrage.addListener === 'function') dunkelAbfrage.addListener(beiSystem);
  }
}
