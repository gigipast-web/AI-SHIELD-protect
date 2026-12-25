export type ViewId =
  | 'dashboard'
  | 'scanner'
  | 'incidents'
  | 'monitoring'
  | 'connectors'
  | 'assistant'
  | 'plans'
  | 'brand';

export type ThreatPillar = 'intrusion' | 'data_leak' | 'deepfake';

export type ThreatCategory =
  | 'intrusion'
  | 'data_leak'
  | 'deepfake'
  | 'phishing'
  | 'bot'
  | 'none';

export type SeverityLevel = 'low' | 'medium' | 'high' | 'critical';

export type IncidentStatus = 'blocked' | 'open' | 'investigating' | 'resolved';

export type ScanType = 'message' | 'url' | 'file' | 'image' | 'audio' | 'video';

export type PlanId = 'free' | 'pro' | 'enterprise';

export interface ShieldModule {
  id: string;
  name: string;
  description: string;
  pillar: ThreatPillar;
  enabled: boolean;
  weight: number;
  proOnly?: boolean;
  blockedCount: number;
  lastChecked: string;
}

export interface IncidentRecord {
  id: string;
  title: string;
  source: string;
  category: Exclude<ThreatCategory, 'none'>;
  pillar: ThreatPillar;
  severity: SeverityLevel;
  status: IncidentStatus;
  timestamp: string;
  details: string;
  recommendedAction: string;
  isDemo?: boolean;
}

export interface ScanIndicator {
  label: string;
  severity: 'low' | 'medium' | 'high';
  detail: string;
}

export interface ScanResult {
  riskScore: number;
  verdict: 'safe' | 'suspicious' | 'malicious';
  threatCategory: ThreatCategory;
  confidence: number;
  summary: string;
  indicators: ScanIndicator[];
  recommendations: string[];
  metadata?: Record<string, string | number | boolean> | null;
  analyzedAt: string;
}

export interface ScanHistoryItem {
  id: string;
  type: ScanType;
  targetLabel: string;
  result: ScanResult;
}

export interface MonitoringRule {
  id: string;
  pattern: string;
  kind: 'domain' | 'ip' | 'bot_agent' | 'keyword';
  action: 'block' | 'alert';
  enabled: boolean;
  hits: number;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  error?: boolean;
}

export interface ConnectorRecord {
  id: string;
  name: string;
  siteDomain: string;
  keyPrefix: string;
  active: boolean;
  eventCount: number;
  lastEventAt: string;
}

export interface AlertSettings {
  webhookUrl: string;
  notifyOnCritical: boolean;
  notifyOnHigh: boolean;
  notifyEmail: string;
}

export interface AlertAudioSettings {
  soundEnabled: boolean;
  soundProfile: 'bip' | 'siren';
  volume: number;
  liveWatchEnabled: boolean;
}

export interface BillingStatus {
  configured: boolean;
  mode: 'stripe' | 'preview';
  pricesConfigured: {
    pro: boolean;
    enterprise: boolean;
  };
}
