import type { IncidentRecord, MonitoringRule, ShieldModule } from '../types';

export const INITIAL_SHIELDS: ShieldModule[] = [
  {
    id: 'intrusion-detection',
    name: 'Détection des intrusions',
    description: 'Surveille les tentatives d’accès anormales, force brute et scans automatisés.',
    pillar: 'intrusion',
    enabled: true,
    weight: 16,
    blockedCount: 14,
    lastChecked: 'Il y a 2 min',
  },
  {
    id: 'ai-bots',
    name: 'Détection des robots IA',
    description: 'Identifie les scrapers autonomes, agents headless et requêtes non humaines.',
    pillar: 'intrusion',
    enabled: true,
    weight: 14,
    blockedCount: 38,
    lastChecked: 'Il y a 1 min',
  },
  {
    id: 'network-watch',
    name: 'Surveillance réseau',
    description: 'Signale les connexions sortantes inhabituelles et destinations à risque.',
    pillar: 'intrusion',
    enabled: true,
    weight: 12,
    blockedCount: 6,
    lastChecked: 'Il y a 4 min',
  },
  {
    id: 'data-protection',
    name: 'Protection des données',
    description: 'Détecte l’exposition de clés API, mots de passe, IBAN et données personnelles.',
    pillar: 'data_leak',
    enabled: true,
    weight: 16,
    blockedCount: 9,
    lastChecked: 'Il y a 3 min',
  },
  {
    id: 'shadow-ai-guard',
    name: 'Contrôle d’accès IA',
    description: 'Prévient l’envoi involontaire de documents confidentiels vers des outils externes.',
    pillar: 'data_leak',
    enabled: false,
    weight: 12,
    proOnly: true,
    blockedCount: 0,
    lastChecked: 'Non activé',
  },
  {
    id: 'anti-phishing',
    name: 'Anti-phishing intelligent',
    description: 'Analyse les faux emails, SMS frauduleux et liens imitant des marques officielles.',
    pillar: 'deepfake',
    enabled: true,
    weight: 14,
    blockedCount: 27,
    lastChecked: 'Il y a 1 min',
  },
  {
    id: 'deepfake-detection',
    name: 'Détection des deepfakes',
    description: 'Inspecte images, faux documents et messages vocaux suspects.',
    pillar: 'deepfake',
    enabled: true,
    weight: 10,
    blockedCount: 5,
    lastChecked: 'À la demande',
  },
  {
    id: 'realtime-alerts',
    name: 'Alertes en temps réel',
    description: 'Affiche immédiatement toute menace critique détectée lors des analyses.',
    pillar: 'intrusion',
    enabled: true,
    weight: 6,
    blockedCount: 11,
    lastChecked: 'Actif',
  },
];

export const SAMPLE_INCIDENTS: IncidentRecord[] = [
  {
    id: 'inc-demo-1',
    title: 'Lien de phishing imitant une banque européenne',
    source: 'verification-securite-client.click',
    category: 'phishing',
    pillar: 'deepfake',
    severity: 'critical',
    status: 'blocked',
    timestamp: new Date(Date.now() - 18 * 60 * 1000).toISOString(),
    details:
      'Domaine récemment enregistré utilisant une extension à risque (.click) et un texte d’urgence généré pour soutirer des identifiants bancaires.',
    recommendedAction: 'Ne pas saisir d’identifiants et signaler le domaine au fournisseur de messagerie.',
    isDemo: true,
  },
  {
    id: 'inc-demo-2',
    title: 'Tentative d’extraction automatisée (scraper IA)',
    source: '185.220.101.42 · Agent Python-urllib',
    category: 'bot',
    pillar: 'intrusion',
    severity: 'high',
    status: 'blocked',
    timestamp: new Date(Date.now() - 75 * 60 * 1000).toISOString(),
    details:
      'Rafale de 420 requêtes en 90 secondes sur des pages de contact et profils publics avec rotation rapide des en-têtes navigateur.',
    recommendedAction: 'Conserver le blocage de l’IP et activer une limite de débit sur les endpoints publics.',
    isDemo: true,
  },
  {
    id: 'inc-demo-3',
    title: 'Clé API détectée dans un fichier partagé',
    source: 'export-configuration.env',
    category: 'data_leak',
    pillar: 'data_leak',
    severity: 'high',
    status: 'open',
    timestamp: new Date(Date.now() - 3.5 * 60 * 60 * 1000).toISOString(),
    details:
      'Une chaîne correspondant à une clé de service cloud a été repérée en clair avant envoi vers un outil externe.',
    recommendedAction: 'Révoquer immédiatement la clé concernée et en générer une nouvelle côté serveur.',
    isDemo: true,
  },
  {
    id: 'inc-demo-4',
    title: 'Note vocale suspectée de clonage IA (vishing)',
    source: 'appel-direction-urgent.mp3',
    category: 'deepfake',
    pillar: 'deepfake',
    severity: 'critical',
    status: 'investigating',
    timestamp: new Date(Date.now() - 7 * 60 * 60 * 1000).toISOString(),
    details:
      'Message vocal demandant un virement immédiat au nom d’un dirigeant avec cadence régulière et absence de bruit de fond naturel.',
    recommendedAction: 'Contre-vérifier systématiquement la demande par téléphone via un numéro officiel connu.',
    isDemo: true,
  },
  {
    id: 'inc-demo-5',
    title: 'Tentatives répétées de connexion SSH',
    source: '91.134.212.18 · Port 22',
    category: 'intrusion',
    pillar: 'intrusion',
    severity: 'medium',
    status: 'blocked',
    timestamp: new Date(Date.now() - 19 * 60 * 60 * 1000).toISOString(),
    details:
      'Séquence de dictionnaire automatisée ciblant les comptes administrateurs standards sur l’infrastructure exposée.',
    recommendedAction: 'Restreindre l’accès SSH aux clés publiques et activer l’authentification multifacteur.',
    isDemo: true,
  },
  {
    id: 'inc-demo-6',
    title: 'Formulaire d’authentification frauduleux signalé',
    source: 'secure-login-portail.xyz',
    category: 'phishing',
    pillar: 'deepfake',
    severity: 'low',
    status: 'resolved',
    timestamp: new Date(Date.now() - 32 * 60 * 60 * 1000).toISOString(),
    details:
      'Alerte ajoutée à la liste locale de domaines bloqués après analyse structurelle du lien.',
    recommendedAction: 'Aucune action supplémentaire requise ; le domaine reste filtré.',
    isDemo: true,
  },
];

export const INITIAL_RULES: MonitoringRule[] = [
  {
    id: 'rule-1',
    pattern: '*.click',
    kind: 'domain',
    action: 'alert',
    enabled: true,
    hits: 14,
    createdAt: '2026-12-10',
  },
  {
    id: 'rule-2',
    pattern: 'GPTBot|CCBot|Bytespider',
    kind: 'bot_agent',
    action: 'block',
    enabled: true,
    hits: 29,
    createdAt: '2026-12-12',
  },
  {
    id: 'rule-3',
    pattern: 'BEGIN PRIVATE KEY',
    kind: 'keyword',
    action: 'block',
    enabled: true,
    hits: 3,
    createdAt: '2026-12-15',
  },
  {
    id: 'rule-4',
    pattern: '185.220.101.42',
    kind: 'ip',
    action: 'block',
    enabled: true,
    hits: 19,
    createdAt: '2026-12-20',
  },
];

export const WEEKLY_ACTIVITY = [
  { day: 'Lun', intrusions: 12, leaks: 2, deepfakes: 4 },
  { day: 'Mar', intrusions: 18, leaks: 4, deepfakes: 6 },
  { day: 'Mer', intrusions: 9, leaks: 1, deepfakes: 3 },
  { day: 'Jeu', intrusions: 24, leaks: 5, deepfakes: 8 },
  { day: 'Ven', intrusions: 16, leaks: 3, deepfakes: 7 },
  { day: 'Sam', intrusions: 7, leaks: 1, deepfakes: 2 },
  { day: 'Dim', intrusions: 11, leaks: 2, deepfakes: 5 },
];

export const CATEGORY_LABELS: Record<string, string> = {
  intrusion: 'Intrusion',
  bot: 'Bot IA',
  data_leak: 'Fuite de données',
  phishing: 'Phishing',
  deepfake: 'Deepfake',
  none: 'Aucune menace',
};

export const PILLAR_LABELS: Record<string, string> = {
  intrusion: 'Attaques & Bots IA',
  data_leak: 'Données & Confidentialité',
  deepfake: 'Deepfakes & Phishing',
};

export const SEVERITY_LABELS: Record<string, string> = {
  low: 'Faible',
  medium: 'Modérée',
  high: 'Élevée',
  critical: 'Critique',
};

export const STATUS_LABELS: Record<string, string> = {
  blocked: 'Bloqué',
  open: 'Ouvert',
  investigating: 'En analyse',
  resolved: 'Résolu',
};

export function formatRelativeTime(isoString: string): string {
  const diffMs = Date.now() - new Date(isoString).getTime();
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  if (mins < 60) return `Il y a ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Il y a ${hours} h`;
  const days = Math.floor(hours / 24);
  return `Il y a ${days} j`;
}

export function computeProtectionScore(
  shields: ShieldModule[],
  incidents: IncidentRecord[]
): number {
  const totalWeight = shields.reduce((acc, s) => acc + s.weight, 0);
  const activeWeight = shields.filter((s) => s.enabled).reduce((acc, s) => acc + s.weight, 0);
  const baseScore = totalWeight > 0 ? Math.round((activeWeight / totalWeight) * 100) : 0;

  const openCritical = incidents.filter(
    (i) => (i.status === 'open' || i.status === 'investigating') && i.severity === 'critical'
  ).length;
  const openHigh = incidents.filter(
    (i) => (i.status === 'open' || i.status === 'investigating') && i.severity === 'high'
  ).length;

  const penalty = Math.min(35, openCritical * 8 + openHigh * 5);
  return Math.max(15, Math.min(100, baseScore - penalty));
}
