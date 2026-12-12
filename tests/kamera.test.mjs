// kamera.test.mjs – Ausschnitt: Welt ↔ Bildschirm, Zoom um einen festen Punkt, Grenzen, Einpassen.
import { run, check, near } from './harness.mjs';
import { Kamera, ZOOM_MIN, ZOOM_MAX, PX_PRO_MM } from '../js/ansicht/kamera.js';

run('Kamera: zuWelt und zuSchirm invers', () => {
  const c = new Kamera();
  c.setze({ x: -12.5, y: 33, z: 1.7 });
  for (const [wx, wy] of [[0, 0], [100, -40], [-3.25, 7.75]]) {
    const [sx, sy] = c.zuSchirm(wx, wy);
    const [x, y] = c.zuWelt(sx, sy);
    near(x, wx, 1e-12, 'x zurück');
    near(y, wy, 1e-12, 'y zurück');
  }
  near(c.massstab, 1.7 * PX_PRO_MM, 1e-12, 'Maßstab = z · px/mm');
  const [sx, sy] = c.zuSchirm(-12.5, 33);
  check(sx === 0 && sy === 0, 'Ecke links oben = (x|y)');
});

run('Kamera: zoome hält den Punkt fest', () => {
  const c = new Kamera();
  c.setze({ x: 10, y: 20, z: 1 });
  const [wx, wy] = c.zuWelt(300, 200);
  c.zoome(2.5, 300, 200);
  const [sx, sy] = c.zuSchirm(wx, wy);
  near(sx, 300, 1e-9, 'sx bleibt');
  near(sy, 200, 1e-9, 'sy bleibt');
  near(c.z, 2.5, 1e-12, 'Zoom 250 %');
  c.zoome(0.5, 50, 70);
  near(c.z, 1.25, 1e-12, 'Zoom 125 %');
});

run('Kamera: Grenzen 10 % … 800 %', () => {
  const c = new Kamera();
  check(ZOOM_MIN === 0.1 && ZOOM_MAX === 8, 'Konstanten');
  c.zoome(1000, 0, 0);
  check(c.z === 8, 'höchstens 800 %');
  c.zoome(1e-6, 0, 0);
  check(c.z === 0.1, 'mindestens 10 %');
  c.setze({ z: 50 });
  check(c.z === 8, 'setze begrenzt oben');
  c.setze({ z: 0 });
  check(c.z === 0.1, 'setze begrenzt unten');
  // auch an der Grenze bleibt der Punkt stehen
  c.setze({ x: 0, y: 0, z: 7 });
  const [wx, wy] = c.zuWelt(120, 80);
  c.zoome(3, 120, 80);
  const [sx, sy] = c.zuSchirm(wx, wy);
  near(sx, 120, 1e-9, 'Punkt fest an der Grenze (x)');
  near(sy, 80, 1e-9, 'Punkt fest an der Grenze (y)');
});

run('Kamera: einpassen', () => {
  const c = new Kamera();
  const g = [100, 50, 300, 150];
  c.einpassen(g, 1000, 600, 32);
  const s = c.sicht(1000, 600);
  check(s[0] <= g[0] && s[1] <= g[1] && s[2] >= g[2] && s[3] >= g[3], 'Grenzen ganz sichtbar');
  near((s[0] + s[2]) / 2, 200, 1e-9, 'waagrecht mittig');
  near((s[1] + s[3]) / 2, 100, 1e-9, 'senkrecht mittig');
  const [ax] = c.zuSchirm(g[0], 0), [bx] = c.zuSchirm(g[2], 0);
  const [, ay] = c.zuSchirm(0, g[1]), [, by] = c.zuSchirm(0, g[3]);
  check(Math.abs(ax - 32) < 1e-6 || Math.abs(ay - 32) < 1e-6, 'eine Seite liegt genau am Rand');
  check(ax >= 32 - 1e-6 && bx <= 968 + 1e-6 && ay >= 32 - 1e-6 && by <= 568 + 1e-6, 'Rand eingehalten');
  // winzige Grenzen: Zoom begrenzt
  c.einpassen([0, 0, 0.01, 0.01], 1000, 600);
  check(c.z === 8, 'kleiner Inhalt: höchstens 800 %');
});
