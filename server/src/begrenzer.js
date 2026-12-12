// Ratenbegrenzung: ein Durable Object je (Kategorie, IP). Festes Fenster von einer Minute.
// Im Speicher stehen nur Zähler, nie die IP-Adresse selbst (der Name wird zu einer Kennung verrechnet).
import { DurableObject } from 'cloudflare:workers';

const FENSTER_MS = 60_000;

export class Begrenzer extends DurableObject {
  /** @returns {Promise<boolean>} true = erlaubt */
  async pruefen(grenze) {
    const jetzt = Date.now();
    let z = await this.ctx.storage.get('z');
    if (!z || jetzt - z.start >= FENSTER_MS) z = { start: jetzt, n: 0 };
    z.n += 1;
    await this.ctx.storage.put('z', z);
    // Aufräumen: nach Ablauf des Fensters verschwindet der Zähler von selbst.
    await this.ctx.storage.setAlarm(z.start + FENSTER_MS + 1000);
    return z.n <= grenze;
  }

  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}
