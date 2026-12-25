import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ChevronRight,
  Lock,
  ScanSearch,
  ShieldCheck,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  PILLAR_LABELS,
  SEVERITY_LABELS,
  STATUS_LABELS,
  WEEKLY_ACTIVITY,
  formatRelativeTime,
} from '../data/initialState';
import type { IncidentRecord, ScanHistoryItem, ShieldModule, ThreatPillar, ViewId } from '../types';

interface OverviewDashboardProps {
  protectionScore: number;
  shields: ShieldModule[];
  incidents: IncidentRecord[];
  scanHistory: ScanHistoryItem[];
  onNavigate: (view: ViewId) => void;
  onSelectIncident: (incident: IncidentRecord) => void;
}

const SEVERITY_TEXT_STYLES: Record<string, string> = {
  low: 'text-slate-600 dark:text-slate-400',
  medium: 'text-amber-700 dark:text-amber-400',
  high: 'text-orange-700 dark:text-orange-400',
  critical: 'text-red-700 dark:text-red-400',
};

const STATUS_TEXT_STYLES: Record<string, string> = {
  blocked: 'text-emerald-700 dark:text-emerald-400',
  resolved: 'text-slate-600 dark:text-slate-400',
  open: 'text-red-700 dark:text-red-400',
  investigating: 'text-amber-700 dark:text-amber-400',
};

function getScoreVerdict(score: number): { label: string; colorClass: string; ringStroke: string } {
  if (score >= 80) {
    return {
      label: 'Protection élevée',
      colorClass: 'text-emerald-700 dark:text-emerald-400',
      ringStroke: '#16A34A',
    };
  }
  if (score >= 55) {
    return {
      label: 'Protection modérée',
      colorClass: 'text-amber-700 dark:text-amber-400',
      ringStroke: '#D97706',
    };
  }
  return {
    label: 'Vigilance requise',
    colorClass: 'text-red-700 dark:text-red-400',
    ringStroke: '#DC2626',
  };
}

export function OverviewDashboard({
  protectionScore,
  shields,
  incidents,
  scanHistory,
  onNavigate,
  onSelectIncident,
}: OverviewDashboardProps) {
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);
  const [heroImgError, setHeroImgError] = useState(false);

  const activeShieldsCount = shields.filter((s) => s.enabled).length;
  const blockedTotal =
    shields.reduce((acc, s) => acc + s.blockedCount, 0) +
    incidents.filter((i) => i.status === 'blocked' && !i.isDemo).length;
  const openAlerts = incidents.filter((i) => i.status === 'open' || i.status === 'investigating');
  const criticalOpenCount = openAlerts.filter((i) => i.severity === 'critical').length;

  const scoreVerdict = getScoreVerdict(protectionScore);
  const ringRadius = 52;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - protectionScore / 100);

  const pillarStats = useMemo(() => {
    const pillars: ThreatPillar[] = ['intrusion', 'data_leak', 'deepfake'];
    return pillars.map((pillar) => {
      const list = shields.filter((s) => s.pillar === pillar);
      const active = list.filter((s) => s.enabled).length;
      const blocked = list.reduce((acc, s) => acc + s.blockedCount, 0);
      const percent = list.length > 0 ? Math.round((active / list.length) * 100) : 0;
      return { pillar, label: PILLAR_LABELS[pillar], active, total: list.length, blocked, percent };
    });
  }, [shields]);

  const maxDailyTotal = Math.max(
    ...WEEKLY_ACTIVITY.map((d) => d.intrusions + d.leaks + d.deepfakes),
    1
  );

  const recentIncidents = incidents.slice(0, 5);
  const hoveredDayData = WEEKLY_ACTIVITY.find((d) => d.day === hoveredDay);

  return (
    <div className="space-y-6">
      {/* Hero Split: Protection Level Indicator + Architectural Shield Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Indice global de posture · Mise à jour instantanée
            </p>
            <div className="mt-5 flex flex-col sm:flex-row sm:items-center gap-6 sm:gap-8">
              <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
                <svg className="w-32 h-32 -rotate-90" viewBox="0 0 128 128" aria-hidden="true">
                  <circle
                    cx="64"
                    cy="64"
                    r={ringRadius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="9"
                    className="text-slate-100 dark:text-slate-800"
                  />
                  <circle
                    cx="64"
                    cy="64"
                    r={ringRadius}
                    fill="none"
                    stroke={scoreVerdict.ringStroke}
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className="transition-all duration-500 ease-out"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-mono text-3xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums leading-none">
                    {protectionScore}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1">
                    sur 100
                  </span>
                </div>
              </div>

              <div className="min-w-0 space-y-2">
                <div className="flex items-center gap-2">
                  {protectionScore >= 80 ? (
                    <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                  )}
                  <h2 className={`text-xl font-semibold tracking-tight ${scoreVerdict.colorClass}`}>
                    {scoreVerdict.label}
                  </h2>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-lg">
                  {activeShieldsCount} modules actifs sur {shields.length}.{' '}
                  {openAlerts.length === 0
                    ? 'Aucune alerte critique ne nécessite d’action immédiate.'
                    : `${openAlerts.length} alerte${openAlerts.length > 1 ? 's' : ''} ouverte${openAlerts.length > 1 ? 's' : ''}${criticalOpenCount > 0 ? ` dont ${criticalOpenCount} critique${criticalOpenCount > 1 ? 's' : ''}` : ''} réduisent temporairement votre score.`}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-7 pt-5 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('scanner')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white dark:bg-blue-600 dark:text-white text-sm font-medium hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ScanSearch className="w-4 h-4 shrink-0" />
              Lancer une analyse
            </button>
            <button
              type="button"
              onClick={() => onNavigate('monitoring')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0" />
              Régler les boucliers
            </button>
          </div>
        </section>

        <section className="lg:col-span-5 relative overflow-hidden rounded-xl border border-slate-200/90 dark:border-slate-800 bg-[#0F172A] min-h-[240px] flex flex-col justify-end">
          {!heroImgError ? (
            <img
              src="/src/assets/images/shield_overview_visual_1798190282318.jpg"
              alt="Couches concentriques de protection numérique AI SHIELD"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgError(true)}
              className="absolute inset-0 w-full h-full object-cover object-center opacity-85"
            />
          ) : (
            <div
              className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950"
              aria-hidden="true"
            />
          )}
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#090F1D]/95 via-[#090F1D]/65 to-[#090F1D]/20"
            aria-hidden="true"
          />
          <div className="relative p-6 sm:p-7 text-white space-y-3">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
              <Lock className="w-3.5 h-3.5 text-slate-300 shrink-0" />
              <span>Protection universelle · 3 piliers couverts</span>
            </div>
            <h3 className="text-xl font-semibold tracking-tight leading-snug text-balance">
              Défense unifiée contre les attaques, fuites et usurpations IA
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Vérifiez un email, un lien, un document ou un média vocal en quelques secondes avec notre moteur d’analyse dédié.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-white hover:text-blue-200 transition-colors pt-1 cursor-pointer whitespace-nowrap"
            >
              Consulter l’assistant cybersécurité
              <ArrowUpRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </section>
      </div>

      {/* 4-Column KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-slate-800">
        <div className="p-5 sm:p-6">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Score de protection
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
            {protectionScore}%
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {activeShieldsCount}/{shields.length} modules actifs
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Menaces neutralisées
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
            {blockedTotal}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Journal local & règles actives
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Alertes à traiter
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
            {openAlerts.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {criticalOpenCount > 0 ? `${criticalOpenCount} priorité critique` : 'Aucune urgence critique'}
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Analyses effectuées
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
            {scanHistory.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Messages, URL, fichiers et médias
          </p>
        </div>
      </div>

      {/* Activity Chart + Pillars Coverage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-5 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Activité de détection sur 7 jours
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Données de référence illustratives réparties par catégorie de menace
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-800 dark:bg-blue-500" aria-hidden="true" />
                Intrusions
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 dark:bg-sky-400" aria-hidden="true" />
                Deepfakes
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 dark:bg-amber-400" aria-hidden="true" />
                Fuites
              </span>
            </div>
          </div>

          <div className="mt-6">
            <div className="h-48 flex items-end justify-between gap-3 sm:gap-5 px-1">
              {WEEKLY_ACTIVITY.map((d) => {
                const total = d.intrusions + d.leaks + d.deepfakes;
                const totalHeightPct = Math.max(12, Math.round((total / maxDailyTotal) * 100));
                const intrusionsPct = (d.intrusions / total) * 100;
                const deepfakesPct = (d.deepfakes / total) * 100;
                const leaksPct = (d.leaks / total) * 100;
                const isHovered = hoveredDay === d.day;

                return (
                  <button
                    key={d.day}
                    type="button"
                    onMouseEnter={() => setHoveredDay(d.day)}
                    onMouseLeave={() => setHoveredDay(null)}
                    onFocus={() => setHoveredDay(d.day)}
                    onBlur={() => setHoveredDay(null)}
                    className="flex-1 h-full flex flex-col items-center justify-end gap-2 group cursor-pointer focus:outline-none"
                    aria-label={`${d.day} : ${total} détections`}
                  >
                    <span
                      className={`font-mono text-[11px] tabular-nums transition-opacity ${
                        isHovered
                          ? 'text-slate-900 dark:text-slate-100 opacity-100 font-semibold'
                          : 'text-slate-400 opacity-80'
                      }`}
                    >
                      {total}
                    </span>
                    <div
                      className="w-full max-w-[44px] flex flex-col justify-end rounded-t-md overflow-hidden transition-transform duration-150 group-hover:scale-[1.03]"
                      style={{ height: `${totalHeightPct}%` }}
                    >
                      <div
                        className="w-full bg-amber-500 dark:bg-amber-400"
                        style={{ height: `${leaksPct}%` }}
                      />
                      <div
                        className="w-full bg-blue-600 dark:bg-sky-400"
                        style={{ height: `${deepfakesPct}%` }}
                      />
                      <div
                        className="w-full bg-slate-800 dark:bg-blue-500"
                        style={{ height: `${intrusionsPct}%` }}
                      />
                    </div>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {d.day}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 min-h-[24px]">
              {hoveredDayData ? (
                <div className="flex flex-wrap items-center gap-3 tabular-nums">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {hoveredDayData.day}
                  </span>
                  <span>{hoveredDayData.intrusions} intrusions & bots</span>
                  <span aria-hidden="true">·</span>
                  <span>{hoveredDayData.deepfakes} phishing & deepfakes</span>
                  <span aria-hidden="true">·</span>
                  <span>{hoveredDayData.leaks} fuites bloquées</span>
                </div>
              ) : (
                <span>Survolez une barre pour afficher le détail journalier.</span>
              )}
            </div>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="pb-5 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Couverture des 3 piliers
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                État des protections activées par domaine de risque
              </p>
            </div>

            <div className="mt-5 space-y-5">
              {pillarStats.map((item) => (
                <div key={item.pillar} className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {item.label}
                    </span>
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                      {item.active}/{item.total} actifs
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        item.percent === 100
                          ? 'bg-emerald-600 dark:bg-emerald-500'
                          : item.percent >= 50
                            ? 'bg-blue-600 dark:bg-blue-500'
                            : 'bg-amber-500'
                      }`}
                      style={{ width: `${item.percent}%` }}
                    />
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {item.blocked} événements bloqués enregistrés
                  </p>
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('monitoring')}
            className="mt-6 w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
          >
            Gérer les modules de surveillance
            <ChevronRight className="w-4 h-4 shrink-0" />
          </button>
        </section>
      </div>

      {/* Recent Incidents Table */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Journal récent des alertes
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Cliquez sur une ligne pour consulter l’analyse et mettre à jour son statut
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('incidents')}
            className="text-sm font-medium text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Tout voir
            <ChevronRight className="w-4 h-4 shrink-0" />
          </button>
        </div>

        {recentIncidents.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Aucune alerte enregistrée dans votre journal local.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('scanner')}
              className="mt-3 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              Analyser un élément suspect
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-6 pr-4 font-medium">Événement</th>
                  <th className="py-3 px-4 font-medium">Catégorie</th>
                  <th className="py-3 px-4 font-medium">Gravité</th>
                  <th className="py-3 px-4 font-medium">Statut</th>
                  <th className="py-3 pl-4 pr-6 font-medium text-right">Horodatage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {recentIncidents.map((inc) => (
                  <tr
                    key={inc.id}
                    onClick={() => onSelectIncident(inc)}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 pl-6 pr-4 min-w-[240px]">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {inc.title}
                      </div>
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-[340px]">
                        {inc.source}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {CATEGORY_LABELS[inc.category]}
                    </td>
                    <td
                      className={`py-3.5 px-4 text-xs font-medium whitespace-nowrap ${SEVERITY_TEXT_STYLES[inc.severity]}`}
                    >
                      {SEVERITY_LABELS[inc.severity]}
                    </td>
                    <td
                      className={`py-3.5 px-4 text-xs font-medium whitespace-nowrap ${STATUS_TEXT_STYLES[inc.status]}`}
                    >
                      {STATUS_LABELS[inc.status]}
                    </td>
                    <td className="py-3.5 pl-4 pr-6 text-xs font-mono text-slate-500 dark:text-slate-400 text-right tabular-nums whitespace-nowrap">
                      {formatRelativeTime(inc.timestamp)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
