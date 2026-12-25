import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Cloud,
  CreditCard,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Palette,
  ScanSearch,
  ShieldAlert,
  SlidersHorizontal,
  Sun,
  Volume2,
  VolumeX,
  Webhook,
  X,
} from 'lucide-react';
import { AssistantView } from './components/AssistantView';
import { BrandLogo } from './components/BrandLogo';
import { BrandView } from './components/BrandView';
import { ConnectorsView } from './components/ConnectorsView';
import { IncidentsView } from './components/IncidentsView';
import { MonitoringView } from './components/MonitoringView';
import { OverviewDashboard } from './components/OverviewDashboard';
import { PlansView } from './components/PlansView';
import { ScannerView } from './components/ScannerView';
import {
  INITIAL_RULES,
  INITIAL_SHIELDS,
  SAMPLE_INCIDENTS,
  computeProtectionScore,
} from './data/initialState';
import { auth, googleProvider, testFirestoreConnection } from './lib/firebase';
import {
  deleteChatMessageCloud,
  deleteConnectorCloud,
  deleteIncidentCloud,
  deleteRuleCloud,
  deleteScanCloud,
  loadCloudWorkspace,
  saveChatMessageCloud,
  saveConnectorCloud,
  saveIncident,
  saveRuleCloud,
  saveScanCloud,
  saveShieldState,
  saveWorkspacePrefs,
  toggleRuleCloud,
  updateConnectorCloud,
  updateIncidentStatusCloud,
} from './lib/cloudStore';
import { playAlertSound, stopAlertSound } from './lib/alertAudio';
import type {
  AlertAudioSettings,
  AlertSettings,
  ChatMessage,
  ConnectorRecord,
  IncidentRecord,
  IncidentStatus,
  MonitoringRule,
  PlanId,
  ScanHistoryItem,
  ShieldModule,
  ThreatPillar,
  ViewId,
} from './types';

const STORAGE_KEYS = {
  shields: 'ai_shield_shields_v1',
  incidents: 'ai_shield_incidents_v1',
  scanHistory: 'ai_shield_scans_v1',
  rules: 'ai_shield_rules_v1',
  chat: 'ai_shield_chat_v1',
  plan: 'ai_shield_plan_v1',
  theme: 'ai_shield_theme_v1',
  connectors: 'ai_shield_connectors_v1',
  alerts: 'ai_shield_alerts_v1',
  audio: 'ai_shield_audio_v1',
};

const DEFAULT_ALERT_SETTINGS: AlertSettings = {
  webhookUrl: '',
  notifyOnCritical: true,
  notifyOnHigh: false,
  notifyEmail: '',
};

const DEFAULT_AUDIO_SETTINGS: AlertAudioSettings = {
  soundEnabled: true,
  soundProfile: 'siren',
  volume: 75,
  liveWatchEnabled: true,
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const NAV_ITEMS: Array<{ id: ViewId; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
  { id: 'scanner', label: 'Scanner IA', icon: ScanSearch },
  { id: 'incidents', label: 'Intrusions & Alertes', icon: ShieldAlert },
  { id: 'monitoring', label: 'Surveillance', icon: SlidersHorizontal },
  { id: 'connectors', label: 'Connecteurs & Alertes', icon: Webhook },
  { id: 'assistant', label: 'Assistant IA', icon: MessageSquare },
  { id: 'plans', label: 'Formules', icon: CreditCard },
  { id: 'brand', label: 'Logos & Marque', icon: Palette },
];

const VIEW_TITLES: Record<ViewId, { breadcrumb: string; title: string }> = {
  dashboard: { breadcrumb: 'AI SHIELD / Vue d’ensemble', title: 'Tableau de bord' },
  scanner: { breadcrumb: 'AI SHIELD / Inspection', title: 'Scanner IA' },
  incidents: { breadcrumb: 'AI SHIELD / Journal', title: 'Intrusions & Alertes' },
  monitoring: { breadcrumb: 'AI SHIELD / Configuration', title: 'Surveillance' },
  connectors: { breadcrumb: 'AI SHIELD / Intégrations', title: 'Connecteurs & Alertes' },
  assistant: { breadcrumb: 'AI SHIELD / Conseil', title: 'Assistant cybersécurité' },
  plans: { breadcrumb: 'AI SHIELD / Offres', title: 'Formules & Tarifs' },
  brand: { breadcrumb: 'AI SHIELD / Identité', title: 'Logos & Marque' },
};

const PLAN_LABELS: Record<PlanId, string> = {
  free: 'Formule Essentiel',
  pro: 'Formule Professionnel',
  enterprise: 'Formule Entreprise',
};

function mapCategoryToPillar(cat: string): ThreatPillar {
  if (cat === 'data_leak') return 'data_leak';
  if (cat === 'phishing' || cat === 'deepfake') return 'deepfake';
  return 'intrusion';
}

export default function App() {
  const [activeView, setActiveView] = useState<ViewId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudConnected, setCloudConnected] = useState(false);
  const savedChatIdsRef = useRef<Set<string>>(new Set());

  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    readStorage<'light' | 'dark'>(STORAGE_KEYS.theme, 'light')
  );
  const [shields, setShields] = useState<ShieldModule[]>(() =>
    readStorage<ShieldModule[]>(STORAGE_KEYS.shields, INITIAL_SHIELDS)
  );
  const [incidents, setIncidents] = useState<IncidentRecord[]>(() =>
    readStorage<IncidentRecord[]>(STORAGE_KEYS.incidents, SAMPLE_INCIDENTS)
  );
  const [scanHistory, setScanHistory] = useState<ScanHistoryItem[]>(() =>
    readStorage<ScanHistoryItem[]>(STORAGE_KEYS.scanHistory, [])
  );
  const [rules, setRules] = useState<MonitoringRule[]>(() =>
    readStorage<MonitoringRule[]>(STORAGE_KEYS.rules, INITIAL_RULES)
  );
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() =>
    readStorage<ChatMessage[]>(STORAGE_KEYS.chat, [])
  );
  const [connectors, setConnectors] = useState<ConnectorRecord[]>(() =>
    readStorage<ConnectorRecord[]>(STORAGE_KEYS.connectors, [])
  );
  const [alertSettings, setAlertSettings] = useState<AlertSettings>(() =>
    readStorage<AlertSettings>(STORAGE_KEYS.alerts, DEFAULT_ALERT_SETTINGS)
  );
  const [audioSettings, setAudioSettings] = useState<AlertAudioSettings>(() =>
    readStorage<AlertAudioSettings>(STORAGE_KEYS.audio, DEFAULT_AUDIO_SETTINGS)
  );
  const [activePlan, setActivePlan] = useState<PlanId>(() =>
    readStorage<PlanId>(STORAGE_KEYS.plan, 'free')
  );

  const [selectedIncident, setSelectedIncident] = useState<IncidentRecord | null>(null);
  const [emergencyAlert, setEmergencyAlert] = useState<IncidentRecord | null>(null);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Check Firestore startup connectivity & subscribe to Google Auth
  useEffect(() => {
    void testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setAvatarError(false);

      if (nextUser && nextUser.emailVerified) {
        setCloudSyncing(true);
        try {
          const data = await loadCloudWorkspace(nextUser.uid);
          if (data.plan) setActivePlan(data.plan);
          if (data.theme) setTheme(data.theme);
          if (data.alertSettings) setAlertSettings(data.alertSettings);
          if (Object.keys(data.shieldStates).length > 0) {
            setShields(
              INITIAL_SHIELDS.map((s) => {
                const remote = data.shieldStates[s.id];
                return remote
                  ? {
                      ...s,
                      enabled: remote.enabled,
                      blockedCount: remote.blockedCount,
                      lastChecked: remote.lastChecked || s.lastChecked,
                    }
                  : s;
              })
            );
          }
          if (data.incidents.length > 0) setIncidents(data.incidents);
          if (data.scans.length > 0) setScanHistory(data.scans);
          if (data.rules.length > 0) setRules(data.rules);
          if (data.chat.length > 0) {
            setChatMessages(data.chat);
            savedChatIdsRef.current = new Set(data.chat.map((m) => m.id));
          }
          if (data.connectors.length > 0) setConnectors(data.connectors);
          setCloudConnected(true);
        } catch (err) {
          console.error('Cloud load error:', err);
          setToastMsg('Synchronisation cloud impossible pour le moment (mode local actif).');
        } finally {
          setCloudSyncing(false);
        }
      } else {
        setCloudConnected(false);
        savedChatIdsRef.current.clear();
      }
    });
    return unsub;
  }, []);

  // Handle Stripe checkout return URL params cleanly
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const billing = params.get('billing');
    const planParam = params.get('plan');
    if (billing === 'success' && (planParam === 'pro' || planParam === 'enterprise')) {
      setActivePlan(planParam);
      setToastMsg(`Paiement confirmé : formule ${PLAN_LABELS[planParam]} activée.`);
      window.history.replaceState({}, '', window.location.pathname);
    } else if (billing === 'cancel') {
      setToastMsg('Paiement annulé. Votre formule actuelle reste inchangée.');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  // LocalStorage mirror for offline resilience & non-signed-in usage
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(theme));
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.shields, JSON.stringify(shields));
      window.localStorage.setItem(STORAGE_KEYS.incidents, JSON.stringify(incidents));
      window.localStorage.setItem(STORAGE_KEYS.scanHistory, JSON.stringify(scanHistory));
      window.localStorage.setItem(STORAGE_KEYS.rules, JSON.stringify(rules));
      window.localStorage.setItem(STORAGE_KEYS.chat, JSON.stringify(chatMessages));
      window.localStorage.setItem(STORAGE_KEYS.connectors, JSON.stringify(connectors));
      window.localStorage.setItem(STORAGE_KEYS.alerts, JSON.stringify(alertSettings));
      window.localStorage.setItem(STORAGE_KEYS.audio, JSON.stringify(audioSettings));
      window.localStorage.setItem(STORAGE_KEYS.plan, JSON.stringify(activePlan));
    } catch {
      // ignore
    }
  }, [
    shields,
    incidents,
    scanHistory,
    rules,
    chatMessages,
    connectors,
    alertSettings,
    audioSettings,
    activePlan,
  ]);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 3600);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  const protectionScore = useMemo(
    () => computeProtectionScore(shields, incidents),
    [shields, incidents]
  );

  const openAlertsCount = useMemo(
    () => incidents.filter((i) => i.status === 'open' || i.status === 'investigating').length,
    [incidents]
  );

  const isCloudReady = Boolean(user && user.emailVerified && cloudConnected);

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      setToastMsg('Connecté avec Google — synchronisation cloud active.');
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user') return;
      setToastMsg('Connexion Google annulée ou bloquée par le navigateur.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setCloudConnected(false);
    setToastMsg('Déconnecté. Mode local actif.');
  };

  const handleNavigate = (view: ViewId) => {
    setActiveView(view);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const dispatchWebhookIfNeeded = async (incident: IncidentRecord) => {
    if (!alertSettings.webhookUrl.trim().startsWith('https://')) return;
    const shouldSend =
      (incident.severity === 'critical' && alertSettings.notifyOnCritical) ||
      (incident.severity === 'high' && alertSettings.notifyOnHigh);
    if (!shouldSend) return;

    try {
      await fetch('/api/notifications/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webhookUrl: alertSettings.webhookUrl,
          title: incident.title,
          severity: incident.severity,
          source: incident.source,
          summary: incident.details,
        }),
      });
    } catch {
      // silent background dispatch failure
    }
  };

  const handleToggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    if (isCloudReady && user) {
      void saveWorkspacePrefs(user.uid, { plan: activePlan, theme: next, alertSettings }).catch(
        () => {}
      );
    }
  };

  const handleToggleShield = (id: string) => {
    setShields((prev) => {
      const updated = prev.map((s) =>
        s.id === id
          ? {
              ...s,
              enabled: !s.enabled,
              lastChecked: !s.enabled ? 'Actif à l’instant' : 'En pause',
            }
          : s
      );
      const changed = updated.find((s) => s.id === id);
      if (changed && isCloudReady && user) {
        void saveShieldState(user.uid, changed).catch(() => {});
      }
      return updated;
    });
  };

  const handleScanComplete = (item: ScanHistoryItem) => {
    setScanHistory((prev) => [item, ...prev].slice(0, 40));
    if (isCloudReady && user) {
      void saveScanCloud(user.uid, item).catch(() => {});
    }

    if (item.result.riskScore >= 40) {
      const cat =
        item.result.threatCategory === 'none' ? 'phishing' : item.result.threatCategory;
      const severity =
        item.result.riskScore >= 75
          ? 'critical'
          : item.result.riskScore >= 55
            ? 'high'
            : 'medium';

      const newIncident: IncidentRecord = {
        id: `inc-${Date.now()}`,
        title:
          item.result.verdict === 'malicious'
            ? `Menace détectée lors du scan (${item.type})`
            : `Élément suspect signalé (${item.type})`,
        source: item.targetLabel,
        category: cat,
        pillar: mapCategoryToPillar(cat),
        severity,
        status: 'open',
        timestamp: item.result.analyzedAt,
        details: item.result.summary,
        recommendedAction:
          item.result.recommendations[0] ||
          'Vérifiez la source avant toute action et isolez le contenu concerné.',
        isDemo: false,
      };
      setIncidents((prev) => [newIncident, ...prev]);
      if (isCloudReady && user) {
        void saveIncident(user.uid, newIncident).catch(() => {});
      }
      void dispatchWebhookIfNeeded(newIncident);
      if (severity === 'critical') {
        triggerEmergency(newIncident);
      } else {
        if (audioSettings.soundEnabled && severity === 'high') {
          playAlertSound('bip', audioSettings.volume);
        }
        setToastMsg('Alerte ajoutée au journal des intrusions.');
      }
    } else {
      setToastMsg('Analyse terminée et ajoutée à votre historique.');
    }
  };

  const handleUpdateIncidentStatus = (id: string, status: IncidentStatus) => {
    setIncidents((prev) => prev.map((inc) => (inc.id === id ? { ...inc, status } : inc)));
    setSelectedIncident((prev) => (prev && prev.id === id ? { ...prev, status } : prev));
    if (isCloudReady && user) {
      void updateIncidentStatusCloud(user.uid, id, status).catch(() => {});
    }
  };

  const handleDeleteIncident = (id: string) => {
    setIncidents((prev) => prev.filter((inc) => inc.id !== id));
    if (selectedIncident?.id === id) setSelectedIncident(null);
    if (isCloudReady && user) {
      void deleteIncidentCloud(user.uid, id).catch(() => {});
    }
  };

  const handleSelectIncidentFromDashboard = (inc: IncidentRecord) => {
    setSelectedIncident(inc);
    setActiveView('incidents');
  };

  const handleAddRule = (ruleData: Omit<MonitoringRule, 'id' | 'hits' | 'createdAt'>) => {
    const newRule: MonitoringRule = {
      ...ruleData,
      id: `rule-${Date.now()}`,
      hits: 0,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setRules((prev) => [newRule, ...prev]);
    if (isCloudReady && user) {
      void saveRuleCloud(user.uid, newRule).catch(() => {});
    }
    setToastMsg('Nouvelle règle de surveillance ajoutée.');
  };

  const handleToggleRule = (id: string) => {
    setRules((prev) => {
      const updated = prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r));
      const changed = updated.find((r) => r.id === id);
      if (changed && isCloudReady && user) {
        void toggleRuleCloud(user.uid, id, changed.enabled, changed.hits).catch(() => {});
      }
      return updated;
    });
  };

  const handleDeleteRule = (id: string) => {
    setRules((prev) => prev.filter((r) => r.id !== id));
    if (isCloudReady && user) {
      void deleteRuleCloud(user.uid, id).catch(() => {});
    }
  };

  const handleSaveAlertSettings = (next: AlertSettings) => {
    setAlertSettings(next);
    if (isCloudReady && user) {
      void saveWorkspacePrefs(user.uid, { plan: activePlan, theme, alertSettings: next }).catch(
        () => {}
      );
    }
    setToastMsg('Préférences de notification sauvegardées.');
  };

  const handleCreateConnector = (connector: ConnectorRecord) => {
    setConnectors((prev) => [connector, ...prev]);
    if (isCloudReady && user) {
      void saveConnectorCloud(user.uid, connector).catch(() => {});
    }
  };

  const handleDeleteConnector = (id: string, keyPrefix: string) => {
    setConnectors((prev) => prev.filter((c) => c.id !== id));
    void fetch(`/api/connectors/keys/${encodeURIComponent(keyPrefix)}`, { method: 'DELETE' }).catch(
      () => {}
    );
    if (isCloudReady && user) {
      void deleteConnectorCloud(user.uid, id).catch(() => {});
    }
    setToastMsg('Connecteur révoqué.');
  };

  const handleSyncConnectorEvents = async (): Promise<number> => {
    if (connectors.length === 0) return 0;
    const prefixes = connectors.map((c) => c.keyPrefix).join(',');
    const res = await fetch(`/api/connectors/events?prefixes=${encodeURIComponent(prefixes)}`);
    if (!res.ok) throw new Error('Sync failed');
    const data = await res.json();
    const events: Array<{
      id: string;
      keyPrefix: string;
      title: string;
      source: string;
      category: Exclude<IncidentRecord['category'], 'none'>;
      severity: IncidentRecord['severity'];
      details: string;
      timestamp: string;
    }> = Array.isArray(data.events) ? data.events : [];

    const existingIds = new Set(incidents.map((i) => i.id));
    const fresh = events.filter((e) => !existingIds.has(e.id));

    if (fresh.length > 0) {
      const mapped: IncidentRecord[] = fresh.map((ev) => ({
        id: ev.id,
        title: ev.title,
        source: ev.source,
        category: ev.category,
        pillar: mapCategoryToPillar(ev.category),
        severity: ev.severity,
        status: 'open',
        timestamp: ev.timestamp,
        details: ev.details,
        recommendedAction: 'Vérifiez les journaux du site connecté et appliquez un blocage IP si nécessaire.',
        isDemo: false,
      }));
      setIncidents((prev) => [...mapped, ...prev]);

      // Update connector counts
      setConnectors((prev) =>
        prev.map((conn) => {
          const added = fresh.filter((e) => e.keyPrefix === conn.keyPrefix);
          if (added.length === 0) return conn;
          const nextConn = {
            ...conn,
            eventCount: conn.eventCount + added.length,
            lastEventAt: added[0].timestamp,
          };
          if (isCloudReady && user) {
            void updateConnectorCloud(user.uid, conn.id, {
              active: nextConn.active,
              eventCount: nextConn.eventCount,
              lastEventAt: nextConn.lastEventAt,
            }).catch(() => {});
          }
          return nextConn;
        })
      );

      if (isCloudReady && user) {
        for (const inc of mapped) {
          void saveIncident(user.uid, inc).catch(() => {});
        }
      }
      for (const inc of mapped) {
        void dispatchWebhookIfNeeded(inc);
      }
      const critical = mapped.find((inc) => inc.severity === 'critical');
      if (critical) {
        triggerEmergency(critical);
      } else if (mapped.some((inc) => inc.severity === 'high') && audioSettings.soundEnabled) {
        playAlertSound('bip', audioSettings.volume);
      }
    }
    return fresh.length;
  };

  const triggerEmergency = (incident: IncidentRecord) => {
    setEmergencyAlert(incident);
    if (audioSettings.soundEnabled) {
      playAlertSound(audioSettings.soundProfile, audioSettings.volume);
    }
  };

  const handleTestEmergencyAlert = () => {
    const sample: IncidentRecord = {
      id: `test-emerg-${Date.now()}`,
      title: 'Test — Intrusion critique simulée',
      source: 'Console AI SHIELD',
      category: 'intrusion',
      pillar: 'intrusion',
      severity: 'critical',
      status: 'open',
      timestamp: new Date().toISOString(),
      details:
        'Ceci est un test local de votre alerte d’urgence et de votre sirène sonore. Aucune menace réelle n’est détectée.',
      recommendedAction: 'Cliquez sur « Couper le son » ou « Fermer » pour arrêter l’alerte.',
      isDemo: true,
    };
    triggerEmergency(sample);
  };

  // Automatic live polling every 15s while tab is visible and connectors exist
  const syncRef = useRef(handleSyncConnectorEvents);
  syncRef.current = handleSyncConnectorEvents;

  useEffect(() => {
    if (!audioSettings.liveWatchEnabled || connectors.length === 0) return;
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncRef.current().catch(() => {});
      }
    }, 15000);
    return () => window.clearInterval(intervalId);
  }, [audioSettings.liveWatchEnabled, connectors.length]);

  const handleChatMessagesChange = (next: ChatMessage[]) => {
    setChatMessages(next);
    if (isCloudReady && user) {
      for (const msg of next) {
        if (msg.text.trim() && !msg.error && !savedChatIdsRef.current.has(msg.id)) {
          // Wait until streaming stops on assistant messages before persisting incomplete chunks
          if (msg.role === 'user') {
            savedChatIdsRef.current.add(msg.id);
            void saveChatMessageCloud(user.uid, msg).catch(() => {});
          }
        }
      }
    }
  };

  const handleClearChat = () => {
    if (isCloudReady && user) {
      for (const msg of chatMessages) {
        void deleteChatMessageCloud(user.uid, msg.id).catch(() => {});
      }
    }
    savedChatIdsRef.current.clear();
    setChatMessages([]);
  };

  const handleClearScanHistory = () => {
    if (isCloudReady && user) {
      for (const s of scanHistory) {
        void deleteScanCloud(user.uid, s.id).catch(() => {});
      }
    }
    setScanHistory([]);
  };

  const handleAskAssistant = (prompt: string) => {
    setPendingPrompt(prompt);
    handleNavigate('assistant');
  };

  const handleSelectPlan = (plan: PlanId) => {
    setActivePlan(plan);
    const unlockPro = plan === 'pro' || plan === 'enterprise';
    setShields((prev) =>
      prev.map((s) =>
        s.id === 'shadow-ai-guard'
          ? { ...s, enabled: unlockPro, lastChecked: unlockPro ? 'Actif' : 'Réservé Pro' }
          : s
      )
    );
    if (isCloudReady && user) {
      void saveWorkspacePrefs(user.uid, { plan, theme, alertSettings }).catch(() => {});
    }
    setToastMsg(
      unlockPro
        ? `Aperçu ${PLAN_LABELS[plan]} activé — bouclier Contrôle d’accès IA débloqué.`
        : 'Retour à la formule Essentiel.'
    );
  };

  const viewMeta = VIEW_TITLES[activeView];

  const SidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand Zone */}
      <div className="h-16 px-6 flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => handleNavigate('dashboard')}
          className="inline-flex items-center gap-2.5 text-left cursor-pointer whitespace-nowrap shrink-0"
        >
          <BrandLogo size={28} className="text-slate-900 dark:text-slate-100 shrink-0" />
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
            AI SHIELD
          </span>
        </button>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          aria-label="Fermer le menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Navigation principale">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleNavigate(id)}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-slate-900 text-white dark:bg-blue-600 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </span>
              {id === 'incidents' && openAlertsCount > 0 && (
                <span
                  className={`font-mono text-xs tabular-nums shrink-0 ${
                    active ? 'text-white/90' : 'text-red-700 dark:text-red-400 font-semibold'
                  }`}
                >
                  {openAlertsCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom account & Firebase Google Login */}
      <div className="p-4 border-t border-slate-200/80 dark:border-slate-800 shrink-0 space-y-2.5">
        {user ? (
          <div className="space-y-2">
            <div className="flex items-center gap-3 px-1">
              {!avatarError ? (
                <img
                  src={user.photoURL || '/src/assets/images/avatar_security_user_1798190283025.jpg'}
                  alt={user.displayName || 'Profil'}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarError(true)}
                  className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center shrink-0">
                  {(user.displayName || user.email || 'U').slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                  {user.displayName || 'Compte Google'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {cloudSyncing ? 'Synchronisation…' : isCloudReady ? 'Cloud synchronisé' : PLAN_LABELS[activePlan]}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              Se déconnecter
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <button
              type="button"
              disabled={!authReady}
              onClick={() => void handleSignIn()}
              className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-slate-900 text-white dark:bg-blue-600 text-xs font-medium hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors cursor-pointer disabled:opacity-50"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              Connexion Google
            </button>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 px-1">
              <Cloud className="w-3 h-3 shrink-0" />
              <span className="truncate">Mode local · {PLAN_LABELS[activePlan]}</span>
            </p>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F6F8FB] dark:bg-[#0B101B] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-white dark:bg-[#0E1525] border-r border-slate-200/90 dark:border-slate-800 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-slate-950/50 backdrop-blur-[1px]"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-72 max-w-[85vw] h-full bg-white dark:bg-[#0E1525] border-r border-slate-200 dark:border-slate-800 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 sticky top-0 z-30 bg-[#F6F8FB]/90 dark:bg-[#0B101B]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              aria-label="Ouvrir le menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate hidden sm:block">
                {viewMeta.breadcrumb}
              </p>
              <h1 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-50 leading-tight truncate">
                {viewMeta.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (audioSettings.soundEnabled) stopAlertSound();
                setAudioSettings((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
              }}
              aria-label={
                audioSettings.soundEnabled
                  ? 'Couper les alertes sonores'
                  : 'Activer les alertes sonores'
              }
              title={
                audioSettings.soundEnabled ? 'Alertes sonores actives' : 'Alertes sonores coupées'
              }
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              {audioSettings.soundEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-400" />
              )}
            </button>
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={theme === 'light' ? 'Activer le thème sombre' : 'Activer le thème clair'}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
            {activeView !== 'scanner' && (
              <button
                type="button"
                onClick={() => handleNavigate('scanner')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white dark:bg-blue-600 text-xs sm:text-sm font-medium hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <ScanSearch className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Scanner</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {activeView === 'dashboard' && (
            <OverviewDashboard
              protectionScore={protectionScore}
              shields={shields}
              incidents={incidents}
              scanHistory={scanHistory}
              onNavigate={handleNavigate}
              onSelectIncident={handleSelectIncidentFromDashboard}
            />
          )}

          {activeView === 'scanner' && (
            <ScannerView
              scanHistory={scanHistory}
              onScanComplete={handleScanComplete}
              onClearHistory={handleClearScanHistory}
              onAskAssistant={handleAskAssistant}
            />
          )}

          {activeView === 'incidents' && (
            <IncidentsView
              incidents={incidents}
              selectedIncident={selectedIncident}
              onSelectIncident={setSelectedIncident}
              onUpdateStatus={handleUpdateIncidentStatus}
              onDeleteIncident={handleDeleteIncident}
              onClearDemo={() => {
                const toRemove = incidents.filter((i) => i.isDemo);
                setIncidents((prev) => prev.filter((i) => !i.isDemo));
                if (isCloudReady && user) {
                  for (const inc of toRemove) {
                    void deleteIncidentCloud(user.uid, inc.id).catch(() => {});
                  }
                }
                setToastMsg('Événements d’exemple supprimés.');
              }}
              onRestoreDemo={() => {
                setIncidents((prev) => {
                  const nonDemo = prev.filter((i) => !i.isDemo);
                  return [...nonDemo, ...SAMPLE_INCIDENTS];
                });
                if (isCloudReady && user) {
                  for (const inc of SAMPLE_INCIDENTS) {
                    void saveIncident(user.uid, inc).catch(() => {});
                  }
                }
                setToastMsg('Événements d’exemple restaurés.');
              }}
              onAskAssistant={handleAskAssistant}
            />
          )}

          {activeView === 'monitoring' && (
            <MonitoringView
              shields={shields}
              rules={rules}
              activePlan={activePlan}
              onToggleShield={handleToggleShield}
              onAddRule={handleAddRule}
              onToggleRule={handleToggleRule}
              onDeleteRule={handleDeleteRule}
              onNavigate={handleNavigate}
            />
          )}

          {activeView === 'connectors' && (
            <ConnectorsView
              connectors={connectors}
              alertSettings={alertSettings}
              audioSettings={audioSettings}
              onSaveAlertSettings={handleSaveAlertSettings}
              onChangeAudioSettings={setAudioSettings}
              onTestEmergencyAlert={handleTestEmergencyAlert}
              onCreateConnector={handleCreateConnector}
              onDeleteConnector={handleDeleteConnector}
              onSyncEvents={handleSyncConnectorEvents}
            />
          )}

          {activeView === 'assistant' && (
            <AssistantView
              messages={chatMessages}
              pendingPrompt={pendingPrompt}
              onConsumePendingPrompt={() => setPendingPrompt(null)}
              onMessagesChange={handleChatMessagesChange}
              onMessageComplete={(msg) => {
                if (isCloudReady && user && !savedChatIdsRef.current.has(msg.id)) {
                  savedChatIdsRef.current.add(msg.id);
                  void saveChatMessageCloud(user.uid, msg).catch(() => {});
                }
              }}
              onClearChat={handleClearChat}
            />
          )}

          {activeView === 'plans' && (
            <PlansView activePlan={activePlan} onSelectPlan={handleSelectPlan} />
          )}

          {activeView === 'brand' && <BrandView />}
        </main>
      </div>

      {emergencyAlert && (
        <div
          role="alertdialog"
          aria-live="assertive"
          aria-label="Alerte critique AI SHIELD"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-2rem)] max-w-2xl rounded-xl border border-red-300 dark:border-red-800 bg-red-600 text-white shadow-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3 min-w-0">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-semibold leading-snug">{emergencyAlert.title}</p>
              <p className="text-xs text-red-100 leading-relaxed line-clamp-2">
                {emergencyAlert.source} · {emergencyAlert.details}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                stopAlertSound();
                setSelectedIncident(emergencyAlert);
                setEmergencyAlert(null);
                setActiveView('incidents');
              }}
              className="px-3 py-1.5 rounded-lg bg-white text-red-700 text-xs font-semibold hover:bg-red-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              Voir l’alerte
            </button>
            <button
              type="button"
              onClick={() => {
                stopAlertSound();
                setEmergencyAlert(null);
              }}
              className="px-3 py-1.5 rounded-lg border border-red-300/70 text-white text-xs font-medium hover:bg-red-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              Couper & fermer
            </button>
          </div>
        </div>
      )}

      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs font-medium shadow-lg max-w-sm"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
