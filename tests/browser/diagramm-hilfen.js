// diagramm-hilfen.js – gemeinsame Helfer für diagramm.spec.js und rotation.spec.js: Werkzeuge und Aktionen über die
// echte Oberfläche wählen (Knopf der Werkzeugleiste, sonst über die Gruppe „Darstellen“, zuletzt die Taste).

const GRUPPE = /: (Darstellen|Représenter|Display)$/;

async function drueckeKnopf(b, touch) {
  if (touch) await b.tap(); else await b.click();
}

const knopfRegel = (name) => new RegExp('^' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '( \\(.\\))?$');

/// wählt ein Werkzeug oder löst eine Aktion aus: name = Beschriftung des Knopfs (ohne Kürzel), taste = Tastenkürzel
export async function waehle(page, info, name, taste) {
  const touch = !!info.project.use.hasTouch;
  const sichtbar = () => page.getByRole('button', { name: knopfRegel(name) }).filter({ visible: true });
  if (!(await sichtbar().count())) {
    const g = page.getByRole('button', { name: GRUPPE }).filter({ visible: true });
    if (await g.count()) {
      await drueckeKnopf(g.first(), touch);
      await page.waitForTimeout(100);
    }
  }
  if (await sichtbar().count()) await drueckeKnopf(sichtbar().first(), touch);
  else await page.keyboard.press(taste);
  await page.waitForTimeout(60);
}
