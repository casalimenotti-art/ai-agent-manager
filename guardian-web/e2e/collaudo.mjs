// VITE_DEMO=1 in Vite, poi E2E_URL=http://127.0.0.1:4173 node e2e/collaudo.mjs.
// Il banner demo è obbligatorio per i test che modificano dati.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const axe = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const base = new URL(process.env.E2E_URL || 'http://127.0.0.1:4173');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname), 'Il collaudo usa solo un server locale');
const browser = await chromium.launch();
const errori = [];
const riusciti = [];

async function prova(nome, verifica) {
  try { await verifica(); riusciti.push(nome); console.log('OK', nome); }
  catch (errore) { errori.push([nome, errore.message]); console.error('ERRORE', nome, errore.message); }
}

async function entra(width = 1440, query = '') {
  const pagina = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
  pagina.setDefaultTimeout(4500);
  pagina.on('pageerror', (errore) => errori.push(['Console', errore.message]));
  await pagina.goto(new URL(query, base).href);
  await pagina.getByText('Modalità dati di esempio', { exact: false }).waitFor();
  await pagina.getByLabel('Email', { exact: true }).fill('menotti');
  await pagina.getByRole('button', { name: 'Entra', exact: true }).click();
  await pagina.getByText('Dati di esempio — solo locale', { exact: true }).waitFor();
  return pagina;
}

const nav = (pagina) => pagina.getByRole('navigation', { name: 'Navigazione' });
const drawer = (pagina) => pagina.locator('.drawer');
const bottone = (box, nome) => box.getByRole('button', { name: nome, exact: typeof nome === 'string' });
const titolo = (pagina, nome) => drawer(pagina).getByRole('heading', { name: nome, exact: typeof nome === 'string' }).waitFor();
const chiudi = (pagina) => bottone(drawer(pagina), 'Chiudi pannello').click();
const apri = (pagina, nome) => bottone(nav(pagina), nome).click();

try {
  const p = await entra();
  const menu = [
    ['Mappa', 'Mappa operativa'], ['Agenti', 'Agenti'], ['Aziende', 'Aziende'], ['Task', 'Task'],
    [/^Approvazioni/, 'Approvazioni'], ['Memoria', 'Memoria condivisa'], ['Email', 'Email'],
    ['Handoff', 'Handoff'], ['Attività', 'Attività'], ['Statistiche', 'Statistiche'],
    ['Workflow', 'Workflow'], ['PC', 'Dispositivi'], ['Impostazioni', 'Impostazioni'],
  ];
  for (const [nome, atteso] of menu) {
    await prova(`Desktop · ${atteso}`, async () => {
      await apri(p, nome); await titolo(p, atteso);
      if (atteso === 'Email') await drawer(p).getByText('Email non collegata', { exact: true }).waitFor();
      await chiudi(p);
    });
  }
  for (const [nome, atteso] of [
    ['Nuovo lavoro', 'Nuovo lavoro'], [/^Notifiche,/, 'Notifiche'], [/^Verifica|^Database/, 'Salute del sistema'],
    [/^PC \d+\/\d+$/, 'Dispositivi'], [/^Da approvare/, 'Approvazioni'],
  ]) {
    await prova(`Centro · ${atteso}`, async () => {
      await bottone(p, nome).click(); await titolo(p, atteso); await chiudi(p);
    });
  }

  await prova('Dettagli e tre stanze', async () => {
    await bottone(p, 'Dettagli').click();
    await p.getByRole('heading', { name: 'Dettagli del Centro' }).waitFor();
    for (const [stanza, nome] of [['Sviluppo & Siti', 'sviluppo'], ['Vendite', 'vendite'], ['Amministrazione', 'amministrazione']]) {
      await p.locator('.porta').filter({ hasText: stanza }).click();
      assert.equal(new URL(p.url()).searchParams.get('s'), nome);
      await bottone(p, 'Guardian: torna al centro').click();
    }
    await bottone(p, 'Chiudi dettagli').click();
  });

  for (const nome of ['iCaller', 'Radar clienti', 'Recupero clienti', 'Recupero incassi', 'Problem solving', 'Amministrazione',
    'Siti web', 'Automazioni', 'Software e integrazioni']) {
    await prova(`Pianeta · ${nome}`, async () => {
      await p.locator('.nexo-pianeta').filter({ has: p.getByText(nome, { exact: true }) }).click();
      await titolo(p, nome);
      await bottone(drawer(p), `Nuovo lavoro in ${nome}`).click();
      await drawer(p).getByLabel(`Cosa deve fare Guardian in ${nome}?`).waitFor();
      await bottone(drawer(p), 'Indietro').click(); await titolo(p, nome); await chiudi(p);
    });
  }

  await prova('Palette: focus, riepilogo in chat e nessun nuovo task', async () => {
    const tutti = async () => {
      await apri(p, 'Task');
      await bottone(drawer(p), 'Tutti').click();
      const n = await drawer(p).locator('.item').count();
      await chiudi(p);
      return n;
    };
    const prima = await tutti();
    const cerca = bottone(p, 'Cerca e comandi (Ctrl+K)');
    await cerca.focus();
    await p.keyboard.press('Control+k');
    const combo = p.getByRole('combobox', { name: /Cerca agenti/ });
    await combo.waitFor();
    await p.keyboard.press('Tab');
    assert.ok(await combo.evaluate((campo) => campo === document.activeElement));
    await p.keyboard.press('Escape');
    assert.ok(await cerca.evaluate((pulsante) => pulsante === document.activeElement));
    await cerca.click();
    await combo.fill('Riepilogo di oggi');
    await p.getByRole('option', { name: 'Riepilogo di oggi', exact: true }).click();
    await p.locator('.msg.guardian').getByText(/Task aperti/).waitFor();
    assert.equal(await tutti(), prima);
    const chat = p.getByRole('textbox', { name: 'Messaggio per Guardian' });
    await chat.fill('Quanti PC sono online?');
    await chat.press('Enter');
    await p.locator('.msg.guardian').getByText(/PC online su \d+ registrati/).waitFor();
  });

  await prova('Aziende: crea in demo e svuota il modulo', async () => {
    await apri(p, 'Aziende');
    const nome = drawer(p).getByLabel('Nome *', { exact: true });
    await nome.fill('Azienda di collaudo');
    await bottone(drawer(p), 'Crea').click();
    await bottone(drawer(p), /^Azienda di collaudo/).waitFor();
    assert.equal(await nome.inputValue(), '');
    await chiudi(p);
  });

  await prova('Approvazioni: richiesta registrata, dettaglio, rifiuto in demo', async () => {
    await apri(p, /^Approvazioni/);
    await bottone(drawer(p), 'Richiedi approvazione').click();
    await drawer(p).getByLabel('Azione proposta *').fill('Richiesta interna di collaudo');
    await bottone(drawer(p), 'Invia richiesta').click();
    const voce = bottone(drawer(p), /^Richiesta interna di collaudo/);
    await voce.waitFor();
    assert.equal(await drawer(p).getByLabel('Azione proposta *').count(), 0);
    await voce.click();
    await bottone(drawer(p), 'Rifiuta').click();
    await drawer(p).getByText('rifiutata', { exact: true }).waitFor();
    await chiudi(p);
  });

  await prova('Memoria: salva, ricarica e azzera il campo', async () => {
    await apri(p, 'Memoria');
    const contenuto = drawer(p).getByLabel('Contenuto *', { exact: true });
    await contenuto.fill('Decisione interna di collaudo');
    await drawer(p).getByLabel(/Fonte \*/).fill('Riunione demo');
    await bottone(drawer(p), 'Salva').click();
    await drawer(p).getByText('Decisione interna di collaudo', { exact: true }).waitFor();
    assert.equal(await contenuto.inputValue(), '');
    await chiudi(p);
  });

  await prova('Agenti: il passaggio a un altro socio aggiorna il responsabile', async () => {
    await apri(p, 'Agenti');
    await bottone(drawer(p), /^Claude Code/).first().click();
    await drawer(p).getByLabel('Task da assegnare').selectOption('2');
    await bottone(drawer(p), 'Assegna').click();
    await bottone(drawer(p), /^#2 /).click();
    await titolo(p, 'Task #2');
    const responsabile = await drawer(p).getByText('Responsabile', { exact: true }).locator('xpath=following-sibling::dd[1]').innerText();
    assert.equal(responsabile, 'Menotti');
    await chiudi(p);
  });

  await prova('Handoff: presa in carico e chiusura in demo', async () => {
    await apri(p, 'Handoff');
    await bottone(drawer(p), 'Prendi in carico').first().click();
    await bottone(drawer(p), 'Chiudi').first().click();
    await drawer(p).getByRole('button', { name: 'chiuso', exact: true, pressed: true }).waitFor();
    await drawer(p).getByText('Rifinire il footer e i contatti', { exact: false }).waitFor();
    await chiudi(p);
  });

  await prova('Task: crea, apre e ferma un lavoro di collaudo', async () => {
    await apri(p, 'Task');
    await bottone(drawer(p), 'Nuovo task').click();
    await drawer(p).getByLabel('Titolo *', { exact: true }).fill('Verifica interna task');
    await bottone(drawer(p), 'Crea task').click();
    await bottone(drawer(p), 'Tutti').click();
    await bottone(drawer(p), /Verifica interna task/).click();
    await bottone(drawer(p), 'Ferma task').click();
    await drawer(p).locator('.pill').getByText('Annullato', { exact: true }).waitFor();
    await chiudi(p);
  });

  await prova('Notifiche: segna come lette in demo', async () => {
    await bottone(p, /^Notifiche,/).click();
    const tutte = bottone(drawer(p), 'Segna tutte come lette');
    await tutte.click();
    await bottone(p, 'Notifiche, 0 non lette').waitFor();
    assert.ok(await tutte.isDisabled());
    await chiudi(p);
  });

  await prova('Accessibilità del Centro: controlli, tastiera e nomi', async () => {
    await p.addScriptTag({ content: axe });
    const violazioni = await p.evaluate(async () => (await window.axe.run({
      runOnly: { type: 'rule', values: ['button-name', 'label', 'aria-valid-attr-value', 'aria-required-children'] },
    })).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]));
    assert.deepEqual(violazioni, []);
  });

  const telefono = await entra(390);
  for (const [nome, atteso] of menu) {
    await prova(`Telefono · ${atteso}`, async () => {
      await bottone(telefono, 'Menu').click();
      await bottone(telefono.getByRole('dialog', { name: 'Menu' }), nome).click();
      await titolo(telefono, atteso);
      await chiudi(telefono);
    });
  }
  await prova('Telefono: Shift+Tab resta nella tendina e Mappa apre le stanze', async () => {
    await bottone(telefono, 'Menu').click();
    await bottone(telefono.getByRole('dialog', { name: 'Menu' }), 'Mappa').click();
    await titolo(telefono, 'Mappa operativa');
    await telefono.keyboard.press('Shift+Tab');
    assert.ok(await drawer(telefono).evaluate((panel) => panel.contains(document.activeElement)));
    await bottone(telefono.locator('.mappa-lista'), 'Vendite').click();
    await telefono.locator('.stanza').getByRole('heading', { name: 'Vendite', exact: true }).waitFor();
  });
  await prova('Voce: entrando in Parete si chiude l’ascolto', async () => {
    const voce = await entra(1440, '?voce=finta');
    await bottone(voce, 'Avvia la conversazione a voce').click();
    await voce.locator('.conv-barra[data-fase="ascolto"]').waitFor();
    await bottone(voce, 'Cerca e comandi (Ctrl+K)').click();
    await voce.getByRole('combobox', { name: /Cerca agenti/ }).fill('Modalità parete');
    await voce.getByRole('option', { name: 'Modalità parete (schermo grande)', exact: true }).click();
    await bottone(voce, 'Esci dalla parete').waitFor();
    assert.equal(await voce.evaluate(() => typeof window.__guardianDici), 'undefined');
    await bottone(voce, 'Esci dalla parete').click();
    await bottone(voce, 'Avvia la conversazione a voce').waitFor();
    await voce.close();
  });
} finally {
  await browser.close();
}

console.log(`${riusciti.length} controlli superati, ${errori.length} errori.`);
if (errori.length) process.exitCode = 1;
