// zeichner-gruppe.js – Darstellung einer Gruppe: die Kinder in ihrer Reihenfolge (Deckkraft der Gruppe wirkt auf
// alle, siehe zeichneObjekt in zeichner.js).
import { registriereZeichner, zeichneObjekt } from './zeichner.js';

registriereZeichner('gruppe', (ctx, o, u) => {
  for (const k of o.objekte || []) zeichneObjekt(ctx, k, u);
});
