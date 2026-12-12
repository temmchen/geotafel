// kamera.js – Ausschnitt der Tafel: Weltkoordinaten (mm) ↔ Bildschirm (CSS-Pixel). Ohne DOM, testbar.
// (x|y) ist der Weltpunkt in der linken oberen Ecke, z der Zoom (1 = 100 % = Echtgröße).

export const ZOOM_MIN = 0.1;
export const ZOOM_MAX = 8;
export const PX_PRO_MM = 96 / 25.4;

export class Kamera {
  constructor() {
    this.x = 0;
    this.y = 0;
    this.z = 1;
    this.pxProMm = PX_PRO_MM;
    this.beiAenderung = null;
  }

  /// Bildschirmpixel je Millimeter
  get massstab() { return this.z * this.pxProMm; }

  zuSchirm(wx, wy) {
    const m = this.massstab;
    return [(wx - this.x) * m, (wy - this.y) * m];
  }

  zuWelt(sx, sy) {
    const m = this.massstab;
    return [sx / m + this.x, sy / m + this.y];
  }

  _geaendert() { if (this.beiAenderung) this.beiAenderung(); }

  setze(a) {
    if (typeof a.x === 'number') this.x = a.x;
    if (typeof a.y === 'number') this.y = a.y;
    if (typeof a.z === 'number') this.z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, a.z));
    this._geaendert();
  }

  /// verschiebt den Ausschnitt um Bildschirmpixel (der Inhalt folgt dem Finger)
  verschiebe(dsx, dsy) {
    const m = this.massstab;
    this.x -= dsx / m;
    this.y -= dsy / m;
    this._geaendert();
  }

  /// Zoom um den Faktor, der Weltpunkt unter (sx|sy) bleibt stehen
  zoome(faktor, sx, sy) {
    const [wx, wy] = this.zuWelt(sx, sy);
    this.z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, this.z * faktor));
    const m = this.massstab;
    this.x = wx - sx / m;
    this.y = wy - sy / m;
    this._geaendert();
  }

  zoomeAuf(z, sx, sy) { this.zoome(z / this.z, sx, sy); }

  /// zeigt die Grenzen [x0, y0, x1, y1] vollständig, mit Rand in Bildschirmpixeln
  einpassen(g, breite, hoehe, rand = 32) {
    const b = Math.max(1, g[2] - g[0]), h = Math.max(1, g[3] - g[1]);
    const z = Math.min((breite - 2 * rand) / (b * this.pxProMm), (hoehe - 2 * rand) / (h * this.pxProMm));
    this.z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
    const m = this.massstab;
    this.x = g[0] - (breite / m - b) / 2;
    this.y = g[1] - (hoehe / m - h) / 2;
    this._geaendert();
  }

  /// wie einpassen, aber in den Bildschirmausschnitt f = [x0, y0, x1, y1] (CSS-Pixel), z. B. den von Leisten freien Teil
  einpassenIn(g, f, rand = 32) {
    const fb = f[2] - f[0], fh = f[3] - f[1];
    const b = Math.max(1, g[2] - g[0]), h = Math.max(1, g[3] - g[1]);
    const z = Math.min((fb - 2 * rand) / (b * this.pxProMm), (fh - 2 * rand) / (h * this.pxProMm));
    this.z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
    const m = this.massstab;
    this.x = g[0] - f[0] / m - (fb / m - b) / 2;
    this.y = g[1] - f[1] / m - (fh / m - h) / 2;
    this._geaendert();
  }

  /// sichtbarer Weltbereich [x0, y0, x1, y1]
  sicht(breite, hoehe) {
    const m = this.massstab;
    return [this.x, this.y, this.x + breite / m, this.y + hoehe / m];
  }

  zustand() { return { x: this.x, y: this.y, z: this.z }; }
}
