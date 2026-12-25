import { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import type { BillingStatus, PlanId } from '../types';

interface PlansViewProps {
  activePlan: PlanId;
  onSelectPlan: (plan: PlanId) => void;
}

const PLANS: Array<{
  id: PlanId;
  name: string;
  audience: string;
  price: string;
  cadence: string;
  description: string;
  highlights: string[];
}> = [
  {
    id: 'free',
    name: 'Essentiel',
    audience: 'Pour les particuliers',
    price: '0 €',
    cadence: 'Pour toujours',
    description:
      'Protection de base pour vérifier les messages, liens douteux et comprendre les menaces du quotidien.',
    highlights: [
      '7 boucliers de protection inclus',
      '20 analyses IA par mois (messages, URL, fichiers)',
      'Historique synchronisé 30 jours',
      'Assistant cybersécurité en accès standard',
    ],
  },
  {
    id: 'pro',
    name: 'Professionnel',
    audience: 'Pour les indépendants et PME',
    price: '29 €',
    cadence: 'par mois · sans engagement',
    description:
      'Défense complète contre les robots IA, les fuites de données internes et les usurpations d’identité.',
    highlights: [
      '8/8 boucliers actifs dont Contrôle d’accès IA',
      'Analyses illimitées (image, audio, vidéo, PDF, code)',
      'Connecteurs sites web & webhooks HTTPS illimités',
      'Exports CSV et journal d’audit étendu',
    ],
  },
  {
    id: 'enterprise',
    name: 'Entreprise',
    audience: 'Pour les organisations',
    price: 'Sur devis',
    cadence: 'déploiement dédié',
    description:
      'Protection centralisée pour vos sites web, équipes et environnements cloud avec accompagnement dédié.',
    highlights: [
      'SSO, gestion fine des rôles et multi-espaces',
      'Connecteurs SIEM, webhooks et API dédiée',
      'Audit périodique des flux IA et deepfakes',
      'Support prioritaire 24/7 et SLA garanti',
    ],
  },
];

const COMPARISON_ROWS = [
  {
    feature: 'Analyses de messages, emails et URL',
    free: '20 / mois',
    pro: 'Illimitées',
    enterprise: 'Illimitées',
  },
  {
    feature: 'Détection deepfakes (image, audio & vidéo)',
    free: '5 / mois',
    pro: 'Illimitées',
    enterprise: 'Illimitées + API',
  },
  {
    feature: 'Contrôle d’accès IA (anti-fuite interne)',
    free: 'Non inclus',
    pro: 'Inclus',
    enterprise: 'Inclus + politiques groupe',
  },
  {
    feature: 'Connecteurs sites web & webhooks',
    free: '1 connecteur',
    pro: 'Illimités',
    enterprise: 'Multi-sites & SIEM',
  },
  {
    feature: 'Rétention de l’historique et exports',
    free: '30 jours · CSV',
    pro: '12 mois · CSV',
    enterprise: 'Personnalisée · API',
  },
];

export function PlansView({ activePlan, onSelectPlan }: PlansViewProps) {
  const [billing, setBilling] = useState<BillingStatus | null>(null);
  const [checkoutPlan, setCheckoutPlan] = useState<PlanId | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/billing/status')
      .then((r) => r.json())
      .then((data: BillingStatus) => {
        if (active) setBilling(data);
      })
      .catch(() => {
        if (active) {
          setBilling({
            configured: false,
            mode: 'preview',
            pricesConfigured: { pro: false, enterprise: false },
          });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const handlePlanAction = async (plan: PlanId) => {
    setNotice(null);
    if (plan === 'free') {
      onSelectPlan('free');
      return;
    }

    const canCheckoutStripe =
      billing?.configured &&
      ((plan === 'pro' && billing.pricesConfigured.pro) ||
        (plan === 'enterprise' && billing.pricesConfigured.enterprise));

    if (!canCheckoutStripe) {
      onSelectPlan(plan);
      setNotice(
        'Le mode aperçu est activé dans votre espace. Pour activer la facturation Stripe réelle, configurez STRIPE_SECRET_KEY et STRIPE_PRICE_PRO / STRIPE_PRICE_ENTERPRISE dans Settings > Secrets.'
      );
      return;
    }

    setCheckoutPlan(plan);
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice(data.error || 'Paiement Stripe indisponible pour le moment.');
        onSelectPlan(plan);
        return;
      }
      if (data.url && typeof data.url === 'string' && data.url.startsWith('https://')) {
        window.location.assign(data.url);
      }
    } catch {
      setNotice('Impossible de démarrer la session Stripe.');
    } finally {
      setCheckoutPlan(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="max-w-2xl space-y-2">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
          Des formules adaptées aux particuliers comme aux entreprises
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          {billing?.configured
            ? 'La facturation sécurisée Stripe est active. Sélectionnez une formule pour démarrer un abonnement.'
            : 'Le paiement Stripe est prêt côté serveur et s’active automatiquement dès configuration des clés dans Settings > Secrets. En attendant, vous pouvez tester toutes les fonctions en aperçu.'}
        </p>
        {notice && (
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400 pt-1">{notice}</p>
        )}
      </div>

      {/* Pricing Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        {PLANS.map((plan) => {
          const isCurrent = activePlan === plan.id;
          const isBusy = checkoutPlan === plan.id;
          const stripeReady =
            billing?.configured &&
            ((plan.id === 'pro' && billing.pricesConfigured.pro) ||
              (plan.id === 'enterprise' && billing.pricesConfigured.enterprise));

          return (
            <section
              key={plan.id}
              className={`bg-white dark:bg-[#111827] rounded-xl p-6 flex flex-col justify-between border transition-colors ${
                plan.id === 'pro'
                  ? 'border-slate-900 dark:border-blue-500'
                  : 'border-slate-200/90 dark:border-slate-800'
              }`}
            >
              <div className="space-y-5">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {plan.audience}
                  </p>
                  <div className="mt-1 flex items-baseline justify-between gap-2">
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {plan.name}
                    </h3>
                    {isCurrent && (
                      <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        Actif
                      </span>
                    )}
                  </div>
                </div>

                <div className="pb-5 border-b border-slate-100 dark:border-slate-800">
                  <span className="font-mono text-3xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
                    {plan.price}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block mt-1">
                    {plan.cadence}
                  </span>
                </div>

                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {plan.description}
                </p>

                <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                  {plan.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span className="leading-snug">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handlePlanAction(plan.id)}
                className={`mt-7 w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-medium transition-colors cursor-pointer disabled:opacity-60 ${
                  isCurrent
                    ? 'border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/40'
                    : plan.id === 'pro'
                      ? 'bg-slate-900 text-white dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                {isBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                {isCurrent
                  ? 'Formule sélectionnée'
                  : stripeReady
                    ? `Passer à ${plan.name} (Stripe)`
                    : plan.id === 'free'
                      ? 'Revenir à Essentiel'
                      : `Activer l’aperçu ${plan.name}`}
              </button>
            </section>
          );
        })}
      </div>

      {/* Concrete Comparison Matrix */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Comparatif détaillé des capacités
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 pl-6 pr-4 font-medium">Capacité</th>
                <th className="py-3 px-4 font-medium">Essentiel</th>
                <th className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                  Professionnel
                </th>
                <th className="py-3 pl-4 pr-6 font-medium">Entreprise</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.feature}>
                  <td className="py-3.5 pl-6 pr-4 font-medium text-slate-900 dark:text-slate-100">
                    {row.feature}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                    {row.free}
                  </td>
                  <td className="py-3.5 px-4 text-xs font-medium text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                    {row.pro}
                  </td>
                  <td className="py-3.5 pl-4 pr-6 text-xs text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                    {row.enterprise}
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
