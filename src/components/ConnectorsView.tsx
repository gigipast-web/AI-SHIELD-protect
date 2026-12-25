import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  Bell,
  Check,
  Copy,
  KeyRound,
  Loader2,
  Plus,
  Radio,
  RefreshCw,
  Send,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatRelativeTime } from '../data/initialState';
import { playAlertSound, stopAlertSound } from '../lib/alertAudio';
import type { AlertAudioSettings, AlertSettings, ConnectorRecord } from '../types';

interface ConnectorsViewProps {
  connectors: ConnectorRecord[];
  alertSettings: AlertSettings;
  audioSettings: AlertAudioSettings;
  onSaveAlertSettings: (next: AlertSettings) => void;
  onChangeAudioSettings: (next: AlertAudioSettings) => void;
  onTestEmergencyAlert: () => void;
  onCreateConnector: (connector: ConnectorRecord) => void;
  onDeleteConnector: (id: string, keyPrefix: string) => void;
  onSyncEvents: () => Promise<number>;
}

export function ConnectorsView({
  connectors,
  alertSettings,
  audioSettings,
  onSaveAlertSettings,
  onChangeAudioSettings,
  onTestEmergencyAlert,
  onCreateConnector,
  onDeleteConnector,
  onSyncEvents,
}: ConnectorsViewProps) {
  const [testingSound, setTestingSound] = useState(false);
  const [name, setName] = useState('');
  const [siteDomain, setSiteDomain] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [newlyIssuedKey, setNewlyIssuedKey] = useState<{
    apiKey: string;
    name: string;
    siteDomain: string;
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);

  // Alert preferences local draft
  const [draftWebhook, setDraftWebhook] = useState(alertSettings.webhookUrl);
  const [draftEmail, setDraftEmail] = useState(alertSettings.notifyEmail);
  const [draftCritical, setDraftCritical] = useState(alertSettings.notifyOnCritical);
  const [draftHigh, setDraftHigh] = useState(alertSettings.notifyOnHigh);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [webhookStatus, setWebhookStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const originUrl = typeof window !== 'undefined' ? window.location.origin : 'https://votre-app';

  const copyText = async (value: string, id: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // clipboard blocked
    }
  };

  const handleCreateConnector = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    const cleanName = name.trim();
    const cleanDomain = siteDomain.trim();
    if (!cleanName || !cleanDomain) {
      setCreateError('Indiquez le nom du connecteur et le domaine du site web.');
      return;
    }

    setCreating(true);
    try {
      const res = await fetch('/api/connectors/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: cleanName, siteDomain: cleanDomain }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Impossible de générer la clé API.');
      }

      onCreateConnector({
        id: `conn-${Date.now()}`,
        name: data.name,
        siteDomain: data.siteDomain,
        keyPrefix: data.keyPrefix,
        active: true,
        eventCount: 0,
        lastEventAt: '',
      });
      setNewlyIssuedKey({
        apiKey: data.apiKey,
        name: data.name,
        siteDomain: data.siteDomain,
      });
      setName('');
      setSiteDomain('');
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Erreur lors de la création.');
    } finally {
      setCreating(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    setSyncFeedback(null);
    try {
      const count = await onSyncEvents();
      setSyncFeedback(
        count > 0
          ? `${count} nouvel${count > 1 ? 'x' : ''} événement${count > 1 ? 's' : ''} importé${count > 1 ? 's' : ''} dans le journal.`
          : 'Aucun nouvel événement externe reçu pour le moment.'
      );
    } catch {
      setSyncFeedback('Impossible de récupérer les événements distants.');
    } finally {
      setSyncing(false);
    }
  };

  const handleSavePrefs = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draftWebhook.trim();
    if (trimmed && !trimmed.startsWith('https://')) {
      setWebhookStatus({
        ok: false,
        msg: 'L’adresse du webhook doit impérativement commencer par https://',
      });
      return;
    }
    onSaveAlertSettings({
      webhookUrl: trimmed,
      notifyEmail: draftEmail.trim(),
      notifyOnCritical: draftCritical,
      notifyOnHigh: draftHigh,
    });
    setWebhookStatus({ ok: true, msg: 'Préférences de notification enregistrées.' });
  };

  const handleTestWebhook = async () => {
    const trimmed = draftWebhook.trim();
    if (!trimmed.startsWith('https://')) {
      setWebhookStatus({
        ok: false,
        msg: 'Saisissez une URL HTTPS valide (ex. Slack, Discord ou endpoint personnalisé).',
      });
      return;
    }
    setTestingWebhook(true);
    setWebhookStatus(null);
    try {
      const res = await fetch('/api/notifications/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webhookUrl: trimmed,
          title: 'Test de notification AI SHIELD',
          severity: 'high',
          source: 'Console AI SHIELD',
          summary: 'Votre canal de notification est bien connecté et prêt à relayer les alertes.',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Échec de l’envoi de test.');
      }
      setWebhookStatus({ ok: true, msg: 'Notification de test transmise avec succès.' });
    } catch (err) {
      setWebhookStatus({
        ok: false,
        msg: err instanceof Error ? err.message : 'Erreur lors du test webhook.',
      });
    } finally {
      setTestingWebhook(false);
    }
  };

  const curlSnippet = newlyIssuedKey
    ? `curl -X POST "${originUrl}/api/connectors/ingest" \\
  -H "Content-Type: application/json" \\
  -H "X-AI-Shield-Key: ${newlyIssuedKey.apiKey}" \\
  -d '{"title":"Bot suspect bloqué","category":"bot","severity":"high","source":"${newlyIssuedKey.siteDomain}","details":"Rafale de requêtes détectée sur /login"}'`
    : '';

  const handleTestSoundClick = () => {
    if (testingSound) {
      stopAlertSound();
      setTestingSound(false);
      return;
    }
    setTestingSound(true);
    playAlertSound(audioSettings.soundProfile, audioSettings.volume, () => {
      setTestingSound(false);
    });
  };

  return (
    <div className="space-y-6">
      {/* Live Watch & Emergency Siren Controls */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              {audioSettings.soundEnabled ? (
                <Volume2 className="w-4 h-4 text-slate-700 dark:text-slate-300 shrink-0" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-400 shrink-0" />
              )}
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Alerte sonore & surveillance en direct
              </h2>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Activez un bip discret ou une sirène d’urgence lors de la détection d’une menace critique et laissez les connecteurs se synchroniser automatiquement tant que l’application est ouverte.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={audioSettings.soundEnabled}
            onClick={() =>
              onChangeAudioSettings({
                ...audioSettings,
                soundEnabled: !audioSettings.soundEnabled,
              })
            }
            className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors duration-200 cursor-pointer ${
              audioSettings.soundEnabled
                ? 'bg-slate-900 dark:bg-blue-600'
                : 'bg-slate-200 dark:bg-slate-700'
            }`}
            aria-label="Activer ou couper les alertes sonores"
          >
            <span
              className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transform transition-transform duration-200 mt-0.5 ${
                audioSettings.soundEnabled ? 'translate-x-5.5' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 pt-2 border-t border-slate-100 dark:border-slate-800 items-center">
          <div className="md:col-span-5 space-y-2">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Type de signal en cas de menace critique
            </p>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/70 rounded-lg w-fit">
              <button
                type="button"
                onClick={() => onChangeAudioSettings({ ...audioSettings, soundProfile: 'bip' })}
                className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  audioSettings.soundProfile === 'bip'
                    ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-50 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Bip discret
              </button>
              <button
                type="button"
                onClick={() => onChangeAudioSettings({ ...audioSettings, soundProfile: 'siren' })}
                className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  audioSettings.soundProfile === 'siren'
                    ? 'bg-white dark:bg-[#111827] text-red-700 dark:text-red-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Sirène d’urgence
              </button>
            </div>
          </div>

          <div className="md:col-span-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="alert-volume"
                className="font-medium text-slate-700 dark:text-slate-300"
              >
                Volume
              </label>
              <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {audioSettings.volume}%
              </span>
            </div>
            <input
              id="alert-volume"
              type="range"
              min={20}
              max={100}
              step={5}
              value={audioSettings.volume}
              onChange={(e) =>
                onChangeAudioSettings({
                  ...audioSettings,
                  volume: Number(e.target.value),
                })
              }
              className="w-full accent-slate-900 dark:accent-blue-500 cursor-pointer"
            />
          </div>

          <div className="md:col-span-3 flex items-center md:justify-end gap-2">
            <button
              type="button"
              onClick={handleTestSoundClick}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer whitespace-nowrap"
            >
              {testingSound ? (
                <>
                  <Square className="w-3.5 h-3.5 text-red-600 fill-red-600" />
                  Arrêter
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5" />
                  Tester le son
                </>
              )}
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
          <label className="inline-flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={audioSettings.liveWatchEnabled}
              onChange={(e) =>
                onChangeAudioSettings({
                  ...audioSettings,
                  liveWatchEnabled: e.target.checked,
                })
              }
              className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-600"
            />
            <Radio className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              Vérifier automatiquement les connecteurs toutes les 15 secondes tant que l’appli est ouverte
            </span>
          </label>

          <button
            type="button"
            onClick={onTestEmergencyAlert}
            className="text-xs font-medium text-red-700 dark:text-red-400 hover:underline cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            Simuler une alerte d’urgence
          </button>
        </div>
      </section>

      {/* Outbound Webhook Notifications */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-slate-600 dark:text-slate-400 shrink-0" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Notifications automatiques en temps réel
              </h2>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Reliez un webhook HTTPS (Slack, Discord ou serveur interne) pour recevoir immédiatement les alertes critiques détectées par le scanner.
            </p>
          </div>
        </div>

        <form onSubmit={handleSavePrefs} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="webhook-url"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                URL du webhook HTTPS (Slack, Discord ou API)
              </label>
              <input
                id="webhook-url"
                type="url"
                value={draftWebhook}
                onChange={(e) => setDraftWebhook(e.target.value)}
                placeholder="https://hooks.slack.com/services/..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="notify-email"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Email de contact sécurité (préférence privée)
              </label>
              <input
                id="notify-email"
                type="email"
                value={draftEmail}
                onChange={(e) => setDraftEmail(e.target.value)}
                placeholder="securite@votre-entreprise.fr"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={draftCritical}
                onChange={(e) => setDraftCritical(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-600"
              />
              Envoyer sur menace critique (score &ge; 75)
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={draftHigh}
                onChange={(e) => setDraftHigh(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-600"
              />
              Envoyer sur menace élevée (score &ge; 55)
            </label>
          </div>

          {webhookStatus && (
            <p
              className={`text-xs font-medium ${
                webhookStatus.ok
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-red-700 dark:text-red-400'
              }`}
            >
              {webhookStatus.msg}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-slate-900 text-white dark:bg-blue-600 text-sm font-medium hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors cursor-pointer"
            >
              Enregistrer les préférences
            </button>
            <button
              type="button"
              disabled={testingWebhook || !draftWebhook.trim()}
              onClick={() => void handleTestWebhook()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {testingWebhook ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              Tester le webhook
            </button>
          </div>
        </form>
      </section>

      {/* Website & API Connectors */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-6 border-b border-slate-100 dark:border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-slate-600 dark:text-slate-400 shrink-0" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Connecteurs sites web & API d’ingestion
                </h2>
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Générez une clé pour envoyer les tentatives d’intrusion ou bots détectés depuis votre site web vers le journal AI SHIELD.
              </p>
            </div>
            <button
              type="button"
              disabled={syncing || connectors.length === 0}
              onClick={() => void handleSync()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              Synchroniser les événements
            </button>
          </div>

          <form onSubmit={(e) => void handleCreateConnector(e)} className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nom (ex. Boutique en ligne)"
              className="md:col-span-5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
            <input
              type="text"
              value={siteDomain}
              onChange={(e) => setSiteDomain(e.target.value)}
              placeholder="Domaine (ex. mon-site.fr)"
              className="md:col-span-5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
            <button
              type="submit"
              disabled={creating}
              className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white dark:bg-blue-600 text-sm font-medium hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Créer
            </button>
          </form>

          {createError && <p className="text-xs text-red-700 dark:text-red-400">{createError}</p>}
          {syncFeedback && (
            <p className="text-xs text-slate-600 dark:text-slate-300">{syncFeedback}</p>
          )}

          {newlyIssuedKey && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/20 p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                    Clé générée pour {newlyIssuedKey.name} — affichée une seule fois
                  </p>
                  <p className="text-xs text-amber-800/80 dark:text-amber-300/80">
                    Copiez-la maintenant dans la configuration serveur de votre site. Seul son préfixe est conservé dans l’historique.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setNewlyIssuedKey(null)}
                  className="text-xs font-medium text-amber-900 dark:text-amber-200 hover:underline cursor-pointer shrink-0"
                >
                  Fermer
                </button>
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 px-3 py-2 rounded-lg bg-white dark:bg-[#0B101B] border border-amber-200/80 dark:border-amber-900/40 font-mono text-xs text-slate-900 dark:text-slate-100 break-all">
                  {newlyIssuedKey.apiKey}
                </code>
                <button
                  type="button"
                  onClick={() => void copyText(newlyIssuedKey.apiKey, 'key')}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-slate-900 text-white dark:bg-blue-600 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copiedId === 'key' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedId === 'key' ? 'Copié' : 'Copier'}
                </button>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-medium text-amber-900 dark:text-amber-200">
                  <span>Exemple d’envoi d’alerte (cURL)</span>
                  <button
                    type="button"
                    onClick={() => void copyText(curlSnippet, 'curl')}
                    className="hover:underline cursor-pointer"
                  >
                    {copiedId === 'curl' ? 'Copié' : 'Copier la commande'}
                  </button>
                </div>
                <pre className="p-3 rounded-lg bg-[#0F172A] text-slate-100 font-mono text-[11px] overflow-x-auto leading-relaxed">
                  {curlSnippet}
                </pre>
              </div>
            </div>
          )}
        </div>

        {connectors.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Aucun connecteur actif. Créez-en un ci-dessus pour relier votre site internet ou votre application.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-6 pr-4 font-medium">Connecteur</th>
                  <th className="py-3 px-4 font-medium">Préfixe clé</th>
                  <th className="py-3 px-4 font-medium text-right">Événements</th>
                  <th className="py-3 px-4 font-medium text-right">Dernière activité</th>
                  <th className="py-3 pl-4 pr-6 font-medium text-right">Révoquer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {connectors.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3.5 pl-6 pr-4">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{c.name}</div>
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                        {c.siteDomain}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {c.keyPrefix}••••
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-900 dark:text-slate-100 text-right tabular-nums">
                      {c.eventCount}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-500 dark:text-slate-400 text-right tabular-nums whitespace-nowrap">
                      {c.lastEventAt ? formatRelativeTime(c.lastEventAt) : 'En attente'}
                    </td>
                    <td className="py-3.5 pl-4 pr-6 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteConnector(c.id, c.keyPrefix)}
                        aria-label={`Révoquer ${c.name}`}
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
        )}
      </section>
    </div>
  );
}
