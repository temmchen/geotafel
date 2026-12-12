// Ein Raum = eine Kopplung einer Tafel mit Handys (Durable Object, WebSocket mit Hibernation).
// Der Server leitet nur verschlüsselte Nutzdaten weiter (`iv`, `nutz`); er kennt den Schlüssel nie.
// Es werden weder Nachrichten noch Codes, Schlüssel oder Tokens protokolliert.
import { DurableObject } from 'cloudflare:workers';
import { gleichText, hash, utf8Laenge, zahl, zufall } from './hilfe.js';

const MAX_NACHRICHT = 256 * 1024; // Bytes je Nachricht
const MAX_PRO_SEKUNDE = 60; // Nachrichten je Gerät und Sekunde
const MAX_HANDYS = 8; // h1 … h8
const MAX_OFFEN = 32; // gleichzeitig offene (auch noch nicht begrüßte) Verbindungen
const MAX_LEBEN_MS = 24 * 3600 * 1000; // spätestens nach 24 h

const GERAET_FORM = /^(tafel|h[1-8])$/;

export class Raum extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    /** @type {null | object} */
    this.meta = null;
    this.raten = new WeakMap();
    this.zuletztGespeichert = 0;
    ctx.blockConcurrencyWhile(async () => {
      this.meta = (await ctx.storage.get('meta')) ?? null;
    });
  }

  // ----- Einstellungen (aus Umgebung, damit Tests die Zeiten verkürzen können) -----

  get inaktivMs() { return zahl(this.env.INAKTIV_MIN, 90) * 60_000; }
  get codeMs() { return zahl(this.env.CODE_SEKUNDEN, 120) * 1000; }
  get halloMs() { return zahl(this.env.HALLO_SEKUNDEN, 5) * 1000; }

  // ----- Aufrufe vom Worker (RPC) -----

  /** Legt den Raum an. Liefert Tafel-Schlüssel und ersten Einmalcode. */
  async anlegen() {
    if (this.meta) return { fehler: 'eingabe', status: 409 };
    const tafelSchluessel = zufall(32);
    const code = zufall(16);
    const jetzt = Date.now();
    this.meta = {
      erstellt: jetzt,
      aktiv: jetzt,
      tafelHash: await hash(tafelSchluessel),
      codeHash: await hash(code),
      codeBis: jetzt + this.codeMs,
      codeBenutzt: false,
      geraete: {},
    };
    await this.speichern();
    await this.alarmPlanen();
    return { ok: true, tafelSchluessel, code, codeBis: this.meta.codeBis };
  }

  /** Neuer Einmalcode; der alte wird ungültig. */
  async neuerCode(tafelSchluessel) {
    if (!this.meta) return { fehler: 'raum_unbekannt', status: 404 };
    if (!(await this.tafelPruefen(tafelSchluessel))) return { fehler: 'token', status: 401 };
    const code = zufall(16);
    const codeHash = await hash(code);
    // Ab hier ohne Unterbrechung (gleichzeitige Beitritte sehen entweder den alten oder den neuen Code).
    this.meta.codeHash = codeHash;
    this.meta.codeBis = Date.now() + this.codeMs;
    this.meta.codeBenutzt = false;
    await this.speichern();
    return { ok: true, code, codeBis: this.meta.codeBis };
  }

  /** Vorprüfung für die Freigabe: Raum vorhanden und Tafel verbunden? */
  freigabeMoeglich() {
    if (!this.meta) return { fehler: 'raum_unbekannt', status: 404 };
    if (!this.socketVon('tafel')) return { fehler: 'raum_unbekannt', status: 409 };
    return { ok: true };
  }

  /** Schickt das Sitzungstoken der Freigabe an die Tafel. */
  freigabeSenden(token, konto, bis) {
    const tafel = this.meta && this.socketVon('tafel');
    if (!tafel) return { fehler: 'raum_unbekannt', status: 409 };
    this.senden(tafel, { art: 'freigabe', token, konto, bis });
    return { ok: true };
  }

  // ----- WebSocket -----

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response(JSON.stringify({ fehler: 'eingabe' }), {
        status: 426,
        headers: { 'content-type': 'application/json' },
      });
    }
    const paar = new WebSocketPair();
    const [client, server] = Object.values(paar);

    const abweisen = (fehler, code) => {
      server.accept();
      server.send(JSON.stringify({ art: 'fehler', fehler }));
      server.close(code, fehler);
    };

    if (!this.meta) {
      abweisen('raum_unbekannt', 4401);
    } else if (this.ctx.getWebSockets().length >= MAX_OFFEN) {
      abweisen('zu_viele', 4429);
    } else {
      this.ctx.acceptWebSocket(server);
      const bis = Date.now() + this.halloMs;
      server.serializeAttachment({ bis });
      await this.alarmPlanen(bis); // die neue Verbindung ist in getWebSockets() hier noch nicht sicher sichtbar
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, nachricht) {
    if (!this.meta) { this.schliessen(ws, 4410, 'raum_geschlossen'); return; }
    const att = ws.deserializeAttachment() ?? {};
    if (att.beendet) return;

    // Rate je Gerät (und je noch unbekannter Verbindung): höchstens 60 Nachrichten pro Sekunde.
    const sek = Math.floor(Date.now() / 1000);
    let r = this.raten.get(ws);
    if (!r || r.sek !== sek) { r = { sek, n: 0 }; this.raten.set(ws, r); }
    r.n += 1;
    if (r.n > MAX_PRO_SEKUNDE) { this.schliessen(ws, 4429, 'zu_viele'); return; }

    if (typeof nachricht !== 'string') {
      this.senden(ws, { art: 'fehler', fehler: 'eingabe' });
      if (!att.geraet) this.schliessen(ws, 4401, 'eingabe');
      return;
    }
    if (nachricht.length > MAX_NACHRICHT || utf8Laenge(nachricht) > MAX_NACHRICHT) {
      this.senden(ws, { art: 'fehler', fehler: 'zu_gross' });
      this.schliessen(ws, 4413, 'zu_gross');
      return;
    }

    let m;
    try { m = JSON.parse(nachricht); } catch { m = null; }
    if (!m || typeof m !== 'object' || typeof m.art !== 'string') {
      this.senden(ws, { art: 'fehler', fehler: 'eingabe' });
      if (!att.geraet) this.schliessen(ws, 4401, 'eingabe');
      return;
    }

    // Nur echte Nachrichten zählen als Aktivität; „ping“ hält den Raum nicht offen.
    if (m.art !== 'ping') await this.beruehren();

    if (!att.geraet) {
      if (m.art !== 'hallo') {
        this.senden(ws, { art: 'fehler', fehler: 'token' });
        this.schliessen(ws, 4401, 'hallo_fehlt');
        return;
      }
      await this.hallo(ws, m);
      return;
    }

    switch (m.art) {
      case 'ping':
        this.senden(ws, { art: 'pong' });
        break;
      case 'daten':
        this.weiterleiten(ws, att, m);
        break;
      case 'trennen':
        await this.trennen(ws, att, m);
        break;
      default:
        this.senden(ws, { art: 'fehler', fehler: 'eingabe' });
    }
  }

  async webSocketClose(ws) {
    this.verbindungEnde(ws);
    try { ws.close(1000, 'ende'); } catch { /* schon zu */ }
  }

  async webSocketError(ws) {
    this.verbindungEnde(ws);
  }

  /** Alarm: Hallo-Frist, Inaktivität, 24-Stunden-Grenze. */
  async alarm() {
    if (!this.meta) return;
    const jetzt = Date.now();
    if (jetzt - this.meta.erstellt >= MAX_LEBEN_MS) { await this.raumSchliessen(4410, 'raum_geschlossen'); return; }
    if (jetzt - this.meta.aktiv >= this.inaktivMs) { await this.raumSchliessen(4408, 'inaktiv'); return; }
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() ?? {};
      if (!att.geraet && !att.beendet && att.bis && jetzt >= att.bis) this.schliessen(ws, 4401, 'hallo_fehlt');
    }
    await this.alarmPlanen();
  }

  // ----- Innenleben -----

  async hallo(ws, m) {
    const meta = this.meta;
    // Alles Asynchrone (Hash) zuerst, danach prüfen und ändern ohne Unterbrechung:
    // so kann ein Einmalcode nicht von zwei gleichzeitigen Beitritten benutzt werden.
    let geraet;
    let neuerSchluessel = null;

    if (m.rolle === 'tafel') {
      if (typeof m.schluessel !== 'string' || !(await this.tafelPruefen(m.schluessel))) {
        return this.abweisen(ws, 'token');
      }
      geraet = 'tafel';
    } else if (m.rolle === 'handy' && typeof m.code === 'string') {
      const h = await hash(m.code);
      const gk = zufall(32);
      const gkHash = await hash(gk);
      if (!this.meta) return this.abweisen(ws, 'raum_unbekannt');
      if (!gleichText(h, meta.codeHash)) return this.abweisen(ws, 'code_ungueltig');
      if (meta.codeBenutzt) return this.abweisen(ws, 'code_benutzt');
      if (Date.now() > meta.codeBis) return this.abweisen(ws, 'code_abgelaufen');
      for (let i = 1; i <= MAX_HANDYS; i++) {
        if (!meta.geraete['h' + i]) { geraet = 'h' + i; break; }
      }
      if (!geraet) return this.abweisen(ws, 'zu_viele');
      meta.codeBenutzt = true;
      meta.geraete[geraet] = { schluesselHash: gkHash };
      neuerSchluessel = gk;
      await this.speichern();
    } else if (m.rolle === 'handy' && typeof m.geraeteSchluessel === 'string') {
      const h = await hash(m.geraeteSchluessel);
      if (!this.meta) return this.abweisen(ws, 'raum_unbekannt');
      for (const [g, eintrag] of Object.entries(meta.geraete)) {
        if (gleichText(h, eintrag.schluesselHash)) { geraet = g; break; }
      }
      if (!geraet) return this.abweisen(ws, 'token');
    } else {
      return this.abweisen(ws, 'eingabe');
    }

    // Eine alte Verbindung desselben Geräts wird abgelöst.
    const alt = this.socketVon(geraet);
    if (alt && alt !== ws) this.schliessen(alt, 4403, 'abgeloest');

    ws.serializeAttachment({ geraet, rolle: m.rolle });
    this.senden(ws, {
      art: 'willkommen',
      geraet,
      ...(neuerSchluessel ? { geraeteSchluessel: neuerSchluessel } : {}),
      geraete: this.geraeteListe(),
    });
    this.anAlleAusser(ws, { art: 'beigetreten', geraet });
    await this.alarmPlanen();
  }

  weiterleiten(ws, att, m) {
    if (typeof m.iv !== 'string' || typeof m.nutz !== 'string' || m.iv.length > 64
      || (m.an !== undefined && (typeof m.an !== 'string' || !GERAET_FORM.test(m.an)))) {
      this.senden(ws, { art: 'fehler', fehler: 'eingabe' });
      return;
    }
    // Es wird nur neu verpackt; der Server liest und verändert die Nutzdaten nicht.
    const text = JSON.stringify({ art: 'daten', von: att.geraet, iv: m.iv, nutz: m.nutz });
    if (m.an !== undefined) {
      const ziel = this.socketVon(m.an);
      if (ziel && ziel !== ws) ziel.send(text);
      return;
    }
    for (const s of this.ctx.getWebSockets()) {
      const a = s.deserializeAttachment() ?? {};
      if (s !== ws && a.geraet && !a.beendet) s.send(text);
    }
  }

  async trennen(ws, att, m) {
    if (att.geraet !== 'tafel') {
      this.senden(ws, { art: 'fehler', fehler: 'eingabe' });
      return;
    }
    if (m.geraet === undefined) {
      await this.raumSchliessen(4410, 'raum_geschlossen');
      return;
    }
    if (typeof m.geraet !== 'string' || !/^h[1-8]$/.test(m.geraet) || !this.meta.geraete[m.geraet]) {
      this.senden(ws, { art: 'fehler', fehler: 'eingabe' });
      return;
    }
    delete this.meta.geraete[m.geraet];
    await this.speichern();
    const ziel = this.socketVon(m.geraet);
    if (ziel) this.schliessen(ziel, 4403, 'entfernt');
    this.anAlleAusser(ziel ?? null, { art: 'gegangen', geraet: m.geraet });
  }

  verbindungEnde(ws) {
    let att;
    try { att = ws.deserializeAttachment() ?? {}; } catch { return; }
    if (!att.geraet || att.beendet) return;
    // Hat das Gerät schon eine neue Verbindung, ist es nicht „gegangen“.
    if (this.socketVon(att.geraet, ws)) return;
    this.anAlleAusser(ws, { art: 'gegangen', geraet: att.geraet });
  }

  async raumSchliessen(code, grund) {
    for (const ws of this.ctx.getWebSockets()) this.schliessen(ws, code, grund);
    this.meta = null;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  async tafelPruefen(schluessel) {
    if (typeof schluessel !== 'string' || !this.meta) return false;
    return gleichText(await hash(schluessel), this.meta.tafelHash);
  }

  socketVon(geraet, ausser = null) {
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === ausser) continue;
      let a;
      try { a = ws.deserializeAttachment(); } catch { continue; }
      if (a && a.geraet === geraet && !a.beendet) return ws;
    }
    return null;
  }

  geraeteListe() {
    const liste = [];
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (a && a.geraet && !a.beendet) liste.push({ geraet: a.geraet, rolle: a.rolle });
    }
    return liste;
  }

  anAlleAusser(ausser, objekt) {
    const text = JSON.stringify(objekt);
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (ws !== ausser && a && a.geraet && !a.beendet) {
        try { ws.send(text); } catch { /* Verbindung schon weg */ }
      }
    }
  }

  senden(ws, objekt) {
    try { ws.send(JSON.stringify(objekt)); } catch { /* Verbindung schon weg */ }
  }

  abweisen(ws, fehler) {
    this.senden(ws, { art: 'fehler', fehler });
    this.schliessen(ws, 4401, fehler);
  }

  schliessen(ws, code, grund) {
    try {
      const a = ws.deserializeAttachment() ?? {};
      ws.serializeAttachment({ ...a, beendet: true });
      ws.close(code, grund);
    } catch { /* schon geschlossen */ }
  }

  /** Letzte Aktivität merken; auf die Platte nur gelegentlich. */
  async beruehren() {
    const jetzt = Date.now();
    this.meta.aktiv = jetzt;
    if (jetzt - this.zuletztGespeichert > Math.min(30_000, this.inaktivMs / 4)) await this.speichern();
  }

  async speichern() {
    if (!this.meta) return;
    this.zuletztGespeichert = Date.now();
    await this.ctx.storage.put('meta', this.meta);
  }

  /** Setzt den Alarm auf den nächsten Zeitpunkt, an dem etwas zu prüfen ist. */
  async alarmPlanen(zusaetzlich = Infinity) {
    if (!this.meta) return;
    let t = Math.min(this.meta.erstellt + MAX_LEBEN_MS, this.meta.aktiv + this.inaktivMs, zusaetzlich);
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment() ?? {};
      if (!a.geraet && !a.beendet && a.bis) t = Math.min(t, a.bis);
    }
    await this.ctx.storage.setAlarm(Math.max(t, Date.now() + 50));
  }
}
