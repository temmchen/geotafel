// playwright.config.js – Browser-Szenarien (tests/browser). Start: npx playwright test
import { defineConfig, devices } from '@playwright/test';

// eigener Port über GEOTAFEL_PORT, z. B. für einen zweiten Stand neben dem laufenden
const PORT = Number(process.env.GEOTAFEL_PORT) || 8741;

export default defineConfig({
  testDir: 'tests/browser',
  outputDir: 'tests/browser/ausgabe',
  timeout: 30000,
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}/`,
    serviceWorkers: 'block',
  },
  webServer: {
    // HTTP/1.1 hält die Verbindungen offen: Mit HTTP/1.0 öffnet jeder Seitenaufruf über 200 neue, bis dem System
    // bei vielen Tests kurz die Ports ausgehen (net::ERR_ADDRESS_INVALID, Zeitüberschreitungen)
    command: `python3 -m http.server ${PORT} --bind 127.0.0.1 --protocol HTTP/1.1`,
    url: `http://127.0.0.1:${PORT}/index.html`,
    reuseExistingServer: true,
  },
  projects: [
    { name: 'mac', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    // interaktives Display: 3840 × 2160 Gerätepixel, Touch
    { name: 'display4k', use: { browserName: 'chromium', viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2, hasTouch: true } },
    { name: 'iphone', use: { ...devices['iPhone 15'] } },
    { name: 'safari', use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1440, height: 900 } } },
    // iPad (WebKit, Touch): nur die Bedienung der Auswahl und des Kontextmenüs
    { name: 'ipad', use: { ...devices['iPad Pro 11'] }, testMatch: /(kontextmenue|kontextmenue-maus|auswahl|bearbeiten|gesten)\.spec\.js$/ },
  ],
});
