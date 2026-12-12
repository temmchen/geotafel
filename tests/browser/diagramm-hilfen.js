// diagramm-hilfen.js – meldet Diagramm, rotierenden Zeiger, Texte und Stil in der laufenden App an, solange
// app.js und index.html sie noch nicht laden (gemeinsam für diagramm.spec.js und rotation.spec.js).

/// lädt Typ, Zeichner, Texte, Werkzeug und Stil (falls app.js und index.html es noch nicht tun)
export async function verdrahteDiagramm(page) {
  await page.evaluate(async () => {
    const u = (p) => new URL(p, document.baseURI).href;
    const { k } = await import(u('js/app.js'));
    const { ergaenze, hat } = await import(u('js/i18n.js'));
    if (!hat('diagramm.titel')) ergaenze((await import(u('js/sprachen/diagramm.js'))).default);
    await import(u('js/modell/typen-diagramm.js'));
    await import(u('js/ansicht/zeichner-diagramm.js'));
    const w = await import(u('js/werkzeuge/diagramm.js'));
    w.einrichten(k);
    if (!document.querySelector('link[href$="css/diagramm.css"]')) {
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = 'css/diagramm.css';
      await new Promise((fertig) => { l.onload = fertig; l.onerror = fertig; document.head.appendChild(l); });
    }
    k.melde('sprache');
    k.plane('alles');
  });
  await page.waitForTimeout(50);
}
