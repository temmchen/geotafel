// befehle.js – Befehle des Handys an der Tafel ausführen (Fernbedienung, Laserpointer, Abschnitt 7.4).
// Funktionen, die andere Pakete liefern (Laserpointer, Abdecken, Stoppuhr, Vollbild), werden über Ereignisse
// angesprochen: `k.melde('fern-<name>', daten)`. Wer ein Ereignis selbst erledigt, setzt `daten.behandelt = true`;
// sonst greift ein eingebauter Ersatz, der die vorhandenen Module benutzt:
//   fern-laser      { x, y } (Welt, mm) oder { aus: true }      Ersatz: werkzeuge/laser.js (zeigeLaser, laserLoeschen)
//   fern-aufdecken  {}                                          Ersatz: nächste Abdeckung der Seite einen Schritt auf
//   fern-stoppuhr   { sekunden? }                               Ersatz: Fenster der Stoppuhr öffnen, Zeit setzen
//   fern-vollbild   {}                                          Ersatz: Vollbild umschalten (der Browser darf es verweigern)
//   fern-befehl     { name, … }                                 jeder Befehl vorab (zum Mitlesen, Protokollieren)
import { werkzeug, aktion } from '../werkzeuge/register.js';
import { schrittLaenge, begrenzeOffen, laenge } from '../kern/abdeckung.js';

function ereignis(k, name, daten) {
  const d = { ...daten, behandelt: false };
  k.melde(name, d);
  return d.behandelt;
}

async function laser(k, n) {
  if (ereignis(k, 'fern-laser', n.aus ? { aus: true } : { x: n.x, y: n.y })) return;
  const m = await import('../werkzeuge/laser.js');
  if (n.aus) { if (m.laserLoeschen) m.laserLoeschen(); return; }
  if (m.laserEinrichten) m.laserEinrichten(k);
  if (m.zeigeLaser) m.zeigeLaser(n.x, n.y);
}

function aufdecken(k) {
  if (ereignis(k, 'fern-aufdecken', {})) return;
  const seite = k.seite();
  const o = seite.objekte.find((x) => x.typ === 'abdeckung' && (x.offen || 0) < laenge(x) - 1e-9);
  if (!o) return;
  const neu = begrenzeOffen(o, (o.offen || 0) + schrittLaenge(o));
  k.fuehreAus({ art: 'aendern', seite: seite.id, id: o.id, felder: { offen: neu } });
}

async function stoppuhr(k, n) {
  if (ereignis(k, 'fern-stoppuhr', n.sekunden ? { sekunden: n.sekunden } : {})) return;
  const a = aktion('stoppuhr');
  if (!a) return;
  if (n.sekunden) {
    try {
      const m = await import('../panels/stoppuhr.js');
      if (m.uhrSetze) m.uhrSetze({ modus: 'zeit', ziel: n.sekunden * 1000 });
    } catch (e) { /* ohne Stoppuhr-Modul bleibt es beim Öffnen */ }
  }
  if (!(a.aktiv && a.aktiv(k))) a.ausfuehren(k);
}

function vollbild(k) {
  if (ereignis(k, 'fern-vollbild', {})) return;
  const w = document.documentElement;
  try {
    if (document.fullscreenElement) { const r = document.exitFullscreen(); if (r && r.catch) r.catch(() => {}); }
    else { const r = w.requestFullscreen && w.requestFullscreen(); if (r && r.catch) r.catch(() => {}); }
  } catch (e) { /* vom Browser verweigert (ohne Berührung der Tafel nicht erlaubt) */ }
}

/// führt einen geprüften Befehl (protokoll.js: pruefeNutz) aus; false, wenn er nichts bewirkt hat
export function fuehreBefehl(k, n) {
  ereignis(k, 'fern-befehl', n);
  switch (n.name) {
    case 'seite_vor': k.geheZuSeite(k.zustand.seitenIndex + 1); return true;
    case 'seite_zurueck': k.geheZuSeite(k.zustand.seitenIndex - 1); return true;
    case 'rueckgaengig': return k.rueckgaengig();
    case 'wiederholen': return k.wiederholen();
    case 'werkzeug':
      if (!werkzeug(n.id)) return false;
      k.setzeWerkzeug(n.id);
      return true;
    case 'zoom': k.ansicht.zoome(Math.max(0.2, Math.min(5, n.f))); return true;
    case 'einpassen': k.ansicht.einpassen(); return true;
    case 'vollbild': vollbild(k); return true;
    case 'aufdecken': aufdecken(k); return true;
    case 'stoppuhr': stoppuhr(k, n).catch(() => {}); return true;
    default: return false;
  }
}

export function fuehreLaser(k, n) {
  laser(k, n).catch(() => {});
}
