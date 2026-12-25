import { useMemo, useState } from 'react';
import { Download, RotateCcw, Search, Trash2, X } from 'lucide-react';
import {
  CATEGORY_LABELS,
  PILLAR_LABELS,
  SEVERITY_LABELS,
  STATUS_LABELS,
  formatRelativeTime,
} from '../data/initialState';
import type { IncidentRecord, IncidentStatus } from '../types';

interface IncidentsViewProps {
  incidents: IncidentRecord[];
  selectedIncident: IncidentRecord | null;
  onSelectIncident: (inc: IncidentRecord | null) => void;
  onUpdateStatus: (id: string, status: IncidentStatus) => void;
  onDeleteIncident: (id: string) => void;
  onClearDemo: () => void;
  onRestoreDemo: () => void;
  onAskAssistant: (prompt: string) => void;
}

const STATUS_FILTERS: Array<{ id: 'all' | IncidentStatus; label: string }> = [
  { id: 'all', label: 'Toutes' },
  { id: 'open', label: 'Ouvertes' },
  { id: 'investigating', label: 'En analyse' },
  { id: 'blocked', label: 'Bloquées' },
  { id: 'resolved', label: 'Résolues' },
];

const SEVERITY_COLORS: Record<string, string> = {
  low: 'text-slate-600 dark:text-slate-400',
  medium: 'text-amber-700 dark:text-amber-400',
  high: 'text-orange-700 dark:text-orange-400',
  critical: 'text-red-700 dark:text-red-400',
};

const STATUS_COLORS: Record<string, string> = {
  blocked: 'text-emerald-700 dark:text-emerald-400',
  resolved: 'text-slate-600 dark:text-slate-400',
  open: 'text-red-700 dark:text-red-400',
  investigating: 'text-amber-700 dark:text-amber-400',
};

export function IncidentsView({
  incidents,
  selectedIncident,
  onSelectIncident,
  onUpdateStatus,
  onDeleteIncident,
  onClearDemo,
  onRestoreDemo,
  onAskAssistant,
}: IncidentsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | IncidentStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const hasDemoItems = incidents.some((i) => i.isDemo);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return incidents.filter((inc) => {
      if (statusFilter !== 'all' && inc.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && inc.category !== categoryFilter) return false;
      if (
        q &&
        !inc.title.toLowerCase().includes(q) &&
        !inc.source.toLowerCase().includes(q) &&
        !inc.details.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [incidents, search, statusFilter, categoryFilter]);

  const exportCsv = () => {
    const header = ['ID', 'Titre', 'Source', 'Catégorie', 'Gravité', 'Statut', 'Date'];
    const escape = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const rows = filtered.map((inc) =>
      [
        inc.id,
        inc.title,
        inc.source,
        CATEGORY_LABELS[inc.category],
        SEVERITY_LABELS[inc.severity],
        STATUS_LABELS[inc.status],
        new Date(inc.timestamp).toISOString(),
      ]
        .map(escape)
        .join(',')
    );
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ai-shield-alertes-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Historique des intrusions et alertes
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {hasDemoItems
              ? 'Inclut des événements d’exemple pour illustrer le suivi. Vos propres analyses à risque s’y ajoutent automatiquement.'
              : 'Journal local contenant uniquement vos alertes enregistrées.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hasDemoItems ? (
            <button
              type="button"
              onClick={onClearDemo}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              Effacer les exemples
            </button>
          ) : (
            <button
              type="button"
              onClick={onRestoreDemo}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              Charger des exemples
            </button>
          )}
          <button
            type="button"
            onClick={exportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white dark:bg-blue-600 text-xs font-medium hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            Exporter CSV
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center gap-3 justify-between">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/70 rounded-lg w-fit">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === f.id
                  ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-50 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher un domaine, IP, titre…"
              className="w-full sm:w-64 pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filtrer par catégorie"
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
          >
            <option value="all">Toutes les catégories</option>
            <option value="intrusion">Intrusion</option>
            <option value="bot">Bot IA</option>
            <option value="data_leak">Fuite de données</option>
            <option value="phishing">Phishing</option>
            <option value="deepfake">Deepfake</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Aucun événement ne correspond à vos filtres.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Modifiez votre recherche ou lancez une nouvelle analyse dans le Scanner IA.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-6 pr-4 font-medium">Alerte</th>
                  <th className="py-3 px-4 font-medium">Pilier</th>
                  <th className="py-3 px-4 font-medium">Gravité</th>
                  <th className="py-3 px-4 font-medium">Statut</th>
                  <th className="py-3 pl-4 pr-6 font-medium text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {filtered.map((inc) => (
                  <tr
                    key={inc.id}
                    onClick={() => onSelectIncident(inc)}
                    className={`transition-colors cursor-pointer ${
                      selectedIncident?.id === inc.id
                        ? 'bg-blue-50/60 dark:bg-blue-950/20'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-3.5 pl-6 pr-4 min-w-[260px]">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {inc.title}
                      </div>
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-[340px]">
                        {inc.source}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {PILLAR_LABELS[inc.pillar]}
                    </td>
                    <td
                      className={`py-3.5 px-4 text-xs font-medium whitespace-nowrap ${SEVERITY_COLORS[inc.severity]}`}
                    >
                      {SEVERITY_LABELS[inc.severity]}
                    </td>
                    <td
                      className={`py-3.5 px-4 text-xs font-medium whitespace-nowrap ${STATUS_COLORS[inc.status]}`}
                    >
                      {STATUS_LABELS[inc.status]}
                    </td>
                    <td className="py-3.5 pl-4 pr-6 font-mono text-xs text-slate-500 dark:text-slate-400 text-right tabular-nums whitespace-nowrap">
                      {formatRelativeTime(inc.timestamp)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Detail Slide-over Drawer */}
      {selectedIncident && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[1px]"
          onClick={() => onSelectIncident(null)}
        >
          <aside
            className="w-full max-w-md h-full bg-white dark:bg-[#111827] border-l border-slate-200 dark:border-slate-800 p-6 overflow-y-auto flex flex-col justify-between shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-6">
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="space-y-1">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {CATEGORY_LABELS[selectedIncident.category]}
                    <span aria-hidden="true"> · </span>
                    {selectedIncident.isDemo ? 'Exemple' : 'Analyse locale'}
                  </p>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                    {selectedIncident.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectIncident(null)}
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                  aria-label="Fermer le panneau"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Gravité</span>
                  <span className={`font-semibold mt-0.5 block ${SEVERITY_COLORS[selectedIncident.severity]}`}>
                    {SEVERITY_LABELS[selectedIncident.severity]}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Statut actuel</span>
                  <span className={`font-semibold mt-0.5 block ${STATUS_COLORS[selectedIncident.status]}`}>
                    {STATUS_LABELS[selectedIncident.status]}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500 dark:text-slate-400 block">Source détectée</span>
                  <span className="font-mono text-slate-900 dark:text-slate-100 mt-0.5 block break-all">
                    {selectedIncident.source}
                  </span>
                </div>
              </div>

              <div className="space-y-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Détails de l’incident
                </h4>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {selectedIncident.details}
                </p>
              </div>

              <div className="space-y-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Action recommandée
                </h4>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {selectedIncident.recommendedAction}
                </p>
              </div>

              <div className="space-y-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Mettre à jour le statut
                </h4>
                <div className="grid grid-cols-2 gap-2">
                  {(['open', 'investigating', 'blocked', 'resolved'] as IncidentStatus[]).map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => onUpdateStatus(selectedIncident.id, st)}
                        className={`py-2 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                          selectedIncident.status === st
                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-blue-600 dark:border-blue-600'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        {STATUS_LABELS[st]}
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>

            <div className="pt-6 mt-6 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onAskAssistant(
                    `Comment réagir à cette alerte : "${selectedIncident.title}" (source : ${selectedIncident.source}, catégorie : ${CATEGORY_LABELS[selectedIncident.category]}, gravité : ${SEVERITY_LABELS[selectedIncident.severity]}) ? Détails : ${selectedIncident.details}`
                  );
                  onSelectIncident(null);
                }}
                className="w-full py-2.5 px-4 rounded-lg bg-slate-900 text-white dark:bg-blue-600 text-sm font-medium hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors cursor-pointer"
              >
                Demander un plan d’action à l’assistant
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteIncident(selectedIncident.id);
                  onSelectIncident(null);
                }}
                className="w-full py-2 px-4 rounded-lg text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
              >
                Supprimer cette alerte
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
