import { Activity, BookOpen, Bot, Building2, ChevronRight, Cpu, GitBranchPlus, ListTodo, LogOut, Network, Settings, ShieldCheck,
  Shuffle, type LucideIcon } from 'lucide-react';
import type { ComponentType } from 'react';
import { useG, type Pannello } from '../../state';
import { ApprovalPanel, ApprovalsPanel, HandoffPanel, MemoriaPanel, NuovoLavoroPanel, TaskPanel, TasksPanel } from './lavoro';
import { AgentePanel, AgentiPanel, AttivitaPanel, AziendaPanel, AziendePanel, ImpostazioniPanel, NotifichePanel, SalutePanel,
  WorkflowPanel } from './sistema';
import { MappaPanel } from './mappa';
import { DispositiviAdminPanel, MacchinaPanel } from './dispositivi';
import { PianetaNexoPanel } from '../PianetiNexo';
import { pianetaNexo } from '../../logic/pianetiNexo';

/** Sezioni dell'HQ. `tab`: voce fissa della barra in basso sul telefono; le altre stanno nel foglio «Altro». */
export const NAV: { p: string; nome: string; icona: LucideIcon; tab?: true }[] = [
  { p: 'mappa', nome: 'Mappa', icona: Network }, { p: 'agenti', nome: 'Squadra', icona: Bot, tab: true }, { p: 'aziende', nome: 'Aziende', icona: Building2 },
  { p: 'tasks', nome: 'Lavori', icona: ListTodo, tab: true }, { p: 'approvazioni', nome: 'Decisioni', icona: ShieldCheck, tab: true },
  { p: 'memoria', nome: 'Memoria', icona: BookOpen },
  { p: 'handoff', nome: 'Handoff', icona: Shuffle }, { p: 'attivita', nome: 'Attività', icona: Activity },
  { p: 'workflow', nome: 'Workflow', icona: GitBranchPlus },
  { p: 'dispositivi', nome: 'PC', icona: Cpu }, { p: 'impostazioni', nome: 'Impostazioni', icona: Settings },
];

function AltroPanel() {
  const { apri, esci } = useG();
  return (
    <ul className="altro-lista">
      {NAV.filter((n) => !n.tab).map((n) => (
        <li key={n.p}><button onClick={() => apri({ p: n.p })}><n.icona size={22} aria-hidden /><span>{n.nome}</span><ChevronRight size={18} aria-hidden /></button></li>
      ))}
      <li><button className="esci" onClick={esci}><LogOut size={22} aria-hidden /><span>Esci</span></button></li>
    </ul>
  );
}

export const PANNELLI: Record<string, { titolo: string; componente: ComponentType<Pannello>; largo?: boolean }> = {
  agenti: { titolo: 'Agenti', componente: AgentiPanel }, agente: { titolo: 'Agente', componente: AgentePanel, largo: true },
  aziende: { titolo: 'Aziende', componente: AziendePanel }, azienda: { titolo: 'Azienda', componente: AziendaPanel, largo: true },
  lavoro: { titolo: 'Nuovo lavoro', componente: NuovoLavoroPanel },
  tasks: { titolo: 'Task', componente: TasksPanel, largo: true }, task: { titolo: 'Task', componente: TaskPanel, largo: true },
  approvazioni: { titolo: 'Approvazioni', componente: ApprovalsPanel }, approvazione: { titolo: 'Approvazione', componente: ApprovalPanel },
  handoff: { titolo: 'Handoff', componente: HandoffPanel }, memoria: { titolo: 'Memoria condivisa', componente: MemoriaPanel },
  notifiche: { titolo: 'Notifiche', componente: NotifichePanel }, attivita: { titolo: 'Attività', componente: AttivitaPanel, largo: true },
  workflow: { titolo: 'Workflow', componente: WorkflowPanel },
  dispositivi: { titolo: 'Dispositivi', componente: DispositiviAdminPanel }, pc: { titolo: 'PC', componente: MacchinaPanel }, salute: { titolo: 'Salute del sistema', componente: SalutePanel },
  impostazioni: { titolo: 'Impostazioni', componente: ImpostazioniPanel },
  altro: { titolo: 'Altro', componente: AltroPanel },
  mappa: { titolo: 'Mappa operativa', componente: MappaPanel, largo: true },
  pianeta: { titolo: 'Pianeta', componente: PianetaNexoPanel, largo: true },
};

export function titoloPannello(p: Pannello) {
  if (p.p === 'pianeta') return pianetaNexo(p.id)?.nome ?? 'Pianeta';
  const base = PANNELLI[p.p]?.titolo ?? p.p;
  return p.id ? `${base} ${/^\d+$/.test(p.id) ? `#${p.id}` : p.id}` : base;
}
