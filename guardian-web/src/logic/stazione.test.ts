import { describe, expect, it } from 'vitest';
import type { Agent, Device } from '../types';
import { postiPC, settoreRobot } from './stazione';

const ora = new Date().toISOString();
const pc = (id: number, nome: string, user_id = 'x'): Device => ({ id, user_id, nome, stato: 'online', limit_reached: false, last_seen: ora });

describe('settoreRobot', () => {
  it('fermo: robot al centro', () => expect(settoreRobot(false, 'correggi bug', ['python'])).toBeNull());
  it('deduce dal testo del lavoro', () => {
    expect(settoreRobot(true, 'Correggi il bug nel codice')).toBe('software');
    expect(settoreRobot(true, 'Nuova landing page')).toBe('siti');
    expect(settoreRobot(true, 'Logo e grafica')).toBe('design');
    expect(settoreRobot(true, 'Ricerca clienti e lead')).toBe('vendite');
  });
  it('usa le capacità se il testo non basta, null se nulla è riconoscibile', () => {
    expect(settoreRobot(true, 'compito', ['vendite', 'dati'])).toBe('vendite');
    expect(settoreRobot(true, 'compito', ['amministrazione'])).toBeNull();
  });
  it('"testo" non è un test', () => expect(settoreRobot(true, 'scrivi il testo')).toBeNull());
});

describe('postiPC', () => {
  it('mappa i nomi veri e lascia Pessotto da collegare', () => {
    const posti = postiPC([pc(1, 'PC-Menotti'), pc(2, 'pc-nico'), pc(3, 'pc-francesco')], [] as Agent[]);
    expect(posti.map((p) => p.nome)).toEqual(['Niko', 'Francesco', 'Menotti', 'Pessotto']);
    expect(posti.map((p) => p.id)).toEqual([2, 3, 1, null]);
    expect(posti[3].daCollegare).toBe(true);
  });
  it('amico3 è Pessotto; un PC sconosciuto tiene il nome originale', () => {
    expect(postiPC([pc(4, 'qualcosa', 'amico3')], [])[3].nome).toBe('Pessotto');
    const [niko] = postiPC([pc(9, 'Portatile')], []);
    expect(niko.nome).toBe('Portatile'); expect(niko.iniziale).toBe('P');
  });
});
