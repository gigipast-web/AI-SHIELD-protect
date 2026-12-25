import { useState } from 'react';
import type { FormEvent } from 'react';
import { Lock, Plus, Trash2 } from 'lucide-react';
import { PILLAR_LABELS } from '../data/initialState';
import type { MonitoringRule, PlanId, ShieldModule, ViewId } from '../types';

interface MonitoringViewProps {
  shields: ShieldModule[];
  rules: MonitoringRule[];
  activePlan: PlanId;
  onToggleShield: (id: string) => void;
  onAddRule: (rule: Omit<MonitoringRule, 'id' | 'hits' | 'createdAt'>) => void;
  onToggleRule: (id: string) => void;
  onDeleteRule: (id: string) => void;
  onNavigate: (view: ViewId) => void;
}

const RULE_KIND_LABELS: Record<MonitoringRule['kind'], string> = {
  domain: 'Domaine',
  ip: 'Adresse IP',
  bot_agent: 'Agent Bot IA',
  keyword: 'Mot-clé sensible',
};

export function MonitoringView({
  shields,
  rules,
  activePlan,
  onToggleShield,
  onAddRule,
  onToggleRule,
  onDeleteRule,
  onNavigate,
}: MonitoringViewProps) {
  const [pattern, setPattern] = useState('');
  const [kind, setKind] = useState<MonitoringRule['kind']>('domain');
  const [action, setAction] = useState<MonitoringRule['action']>('block');
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = pattern.trim();
    if (cleaned.length < 2) {
      setFormError('Veuillez saisir un motif valide (au moins 2 caractères).');
      return;
    }
    setFormError(null);
    onAddRule({ pattern: cleaned, kind, action, enabled: true });
    setPattern('');
  };

  return (
    <div className="space-y-6">
      {/* Shield Modules Grid */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Modules de protection actifs
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Chaque activation ou désactivation met immédiatement à jour votre score de protection global.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            {shields.filter((s) => s.enabled).length}/{shields.length} activés
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {shields.map((shield) => {
            const locked = shield.proOnly && activePlan === 'free';
            return (
              <div
                key={shield.id}
                className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {shield.name}
                    </h3>
                    {shield.proOnly && (
                      <span className="text-[11px] font-medium text-blue-700 dark:text-blue-400 whitespace-nowrap">
                        Pro
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {shield.description}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-500 tabular-nums pt-1">
                    {PILLAR_LABELS[shield.pillar]}
                    <span aria-hidden="true"> · </span>
                    {shield.blockedCount} bloqués
                    <span aria-hidden="true"> · </span>
                    {shield.lastChecked}
                  </p>
                </div>

                {locked ? (
                  <button
                    type="button"
                    onClick={() => onNavigate('plans')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 shrink-0 cursor-pointer whitespace-nowrap"
                  >
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    Débloquer
                  </button>
                ) : (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={shield.enabled}
                    aria-label={`${shield.enabled ? 'Désactiver' : 'Activer'} ${shield.name}`}
                    onClick={() => onToggleShield(shield.id)}
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#111827] ${
                      shield.enabled ? 'bg-slate-900 dark:bg-blue-600' : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transform transition-transform duration-200 mt-0.5 ${
                        shield.enabled ? 'translate-x-5.5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Custom Filtering Rules */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-6 border-b border-slate-100 dark:border-slate-800 space-y-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Règles de surveillance personnalisées
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Définissez vos propres motifs de filtrage (domaines, adresses IP, agents bots ou termes sensibles).
            </p>
          </div>

          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <input
              type="text"
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              placeholder="Ex. *.ru, 198.51.100.24, ClaudeBot, IBAN..."
              className="md:col-span-5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
            />
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as MonitoringRule['kind'])}
              aria-label="Type de règle"
              className="md:col-span-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            >
              <option value="domain">Domaine</option>
              <option value="ip">Adresse IP</option>
              <option value="bot_agent">Agent Bot IA</option>
              <option value="keyword">Mot-clé sensible</option>
            </select>
            <select
              value={action}
              onChange={(e) => setAction(e.target.value as MonitoringRule['action'])}
              aria-label="Action"
              className="md:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3 py-2 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            >
              <option value="block">Bloquer</option>
              <option value="alert">Alerter</option>
            </select>
            <button
              type="submit"
              className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white dark:bg-blue-600 text-sm font-medium hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              Ajouter
            </button>
          </form>
          {formError && (
            <p className="text-xs text-red-700 dark:text-red-400">{formError}</p>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 pl-6 pr-4 font-medium">Motif</th>
                <th className="py-3 px-4 font-medium">Type</th>
                <th className="py-3 px-4 font-medium">Action</th>
                <th className="py-3 px-4 font-medium text-right">Correspondances</th>
                <th className="py-3 px-4 font-medium text-right">État</th>
                <th className="py-3 pl-4 pr-6 font-medium text-right">Supprimer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {rules.map((rule) => (
                <tr key={rule.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-3 pl-6 pr-4 font-mono text-xs text-slate-900 dark:text-slate-100">
                    {rule.pattern}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {RULE_KIND_LABELS[rule.kind]}
                  </td>
                  <td
                    className={`py-3 px-4 text-xs font-medium whitespace-nowrap ${
                      rule.action === 'block'
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {rule.action === 'block' ? 'Bloquer' : 'Alerter'}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-300 text-right tabular-nums">
                    {rule.hits}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => onToggleRule(rule.id)}
                      className={`text-xs font-medium cursor-pointer hover:underline ${
                        rule.enabled
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {rule.enabled ? 'Active' : 'En pause'}
                    </button>
                  </td>
                  <td className="py-3 pl-4 pr-6 text-right">
                    <button
                      type="button"
                      onClick={() => onDeleteRule(rule.id)}
                      aria-label={`Supprimer la règle ${rule.pattern}`}
                      className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
