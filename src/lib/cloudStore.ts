import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from './firebase';
import type {
  AlertSettings,
  ChatMessage,
  ConnectorRecord,
  IncidentRecord,
  IncidentStatus,
  MonitoringRule,
  PlanId,
  ScanHistoryItem,
  ShieldModule,
} from '../types';

function safeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  return cleaned || `id-${Date.now()}`;
}

function clip(val: string, max: number): string {
  return String(val ?? '').slice(0, max);
}

export interface LoadedCloudWorkspace {
  plan: PlanId | null;
  theme: 'light' | 'dark' | null;
  alertSettings: AlertSettings | null;
  shieldStates: Record<string, { enabled: boolean; blockedCount: number; lastChecked: string }>;
  incidents: IncidentRecord[];
  scans: ScanHistoryItem[];
  rules: MonitoringRule[];
  chat: ChatMessage[];
  connectors: ConnectorRecord[];
}

export async function loadCloudWorkspace(uid: string): Promise<LoadedCloudWorkspace> {
  const userPath = `users/${uid}`;
  let plan: PlanId | null = null;
  let theme: 'light' | 'dark' | null = null;
  let alertSettings: AlertSettings | null = null;

  try {
    const wsSnap = await getDoc(doc(db, 'users', uid));
    if (wsSnap.exists()) {
      const data = wsSnap.data();
      if (data.plan === 'free' || data.plan === 'pro' || data.plan === 'enterprise') {
        plan = data.plan;
      }
      if (data.theme === 'light' || data.theme === 'dark') {
        theme = data.theme;
      }
      alertSettings = {
        webhookUrl: typeof data.webhookUrl === 'string' ? data.webhookUrl : '',
        notifyOnCritical: Boolean(data.notifyOnCritical),
        notifyOnHigh: Boolean(data.notifyOnHigh),
        notifyEmail: typeof data.notifyEmail === 'string' ? data.notifyEmail : '',
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  const shieldStates: LoadedCloudWorkspace['shieldStates'] = {};
  try {
    const sSnap = await getDocs(
      query(collection(db, 'users', uid, 'shields'), where('ownerId', '==', uid), limit(20))
    );
    sSnap.forEach((d) => {
      const data = d.data();
      shieldStates[d.id] = {
        enabled: Boolean(data.enabled),
        blockedCount: Number(data.blockedCount) || 0,
        lastChecked: String(data.lastChecked || ''),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `${userPath}/shields`);
  }

  const incidents: IncidentRecord[] = [];
  try {
    const iSnap = await getDocs(
      query(collection(db, 'users', uid, 'incidents'), where('ownerId', '==', uid), limit(100))
    );
    iSnap.forEach((d) => {
      const data = d.data();
      incidents.push({
        id: d.id,
        title: String(data.title || ''),
        source: String(data.source || ''),
        category: data.category,
        pillar: data.pillar,
        severity: data.severity,
        status: data.status,
        timestamp: String(data.timestamp || ''),
        details: String(data.details || ''),
        recommendedAction: String(data.recommendedAction || ''),
        isDemo: Boolean(data.isDemo),
      });
    });
    incidents.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `${userPath}/incidents`);
  }

  const scans: ScanHistoryItem[] = [];
  try {
    const scSnap = await getDocs(
      query(collection(db, 'users', uid, 'scans'), where('ownerId', '==', uid), limit(50))
    );
    scSnap.forEach((d) => {
      const data = d.data();
      scans.push({
        id: d.id,
        type: data.type,
        targetLabel: String(data.targetLabel || ''),
        result: {
          riskScore: Number(data.riskScore) || 0,
          verdict: data.verdict,
          threatCategory: data.threatCategory,
          confidence: Number(data.confidence) || 0,
          summary: String(data.summary || ''),
          indicators: Array.isArray(data.indicators) ? data.indicators : [],
          recommendations: Array.isArray(data.recommendations) ? data.recommendations : [],
          analyzedAt: String(data.analyzedAt || ''),
        },
      });
    });
    scans.sort(
      (a, b) => new Date(b.result.analyzedAt).getTime() - new Date(a.result.analyzedAt).getTime()
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `${userPath}/scans`);
  }

  const rules: MonitoringRule[] = [];
  try {
    const rSnap = await getDocs(
      query(collection(db, 'users', uid, 'rules'), where('ownerId', '==', uid), limit(100))
    );
    rSnap.forEach((d) => {
      const data = d.data();
      rules.push({
        id: d.id,
        pattern: String(data.pattern || ''),
        kind: data.kind,
        action: data.action,
        enabled: Boolean(data.enabled),
        hits: Number(data.hits) || 0,
        createdAt: String(data.createdDate || ''),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `${userPath}/rules`);
  }

  const chat: ChatMessage[] = [];
  try {
    const cSnap = await getDocs(
      query(collection(db, 'users', uid, 'chat'), where('ownerId', '==', uid), limit(60))
    );
    cSnap.forEach((d) => {
      const data = d.data();
      chat.push({
        id: d.id,
        role: data.role,
        text: String(data.text || ''),
        timestamp: String(data.timestamp || ''),
      });
    });
    chat.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `${userPath}/chat`);
  }

  const connectors: ConnectorRecord[] = [];
  try {
    const kSnap = await getDocs(
      query(collection(db, 'users', uid, 'connectors'), where('ownerId', '==', uid), limit(30))
    );
    kSnap.forEach((d) => {
      const data = d.data();
      connectors.push({
        id: d.id,
        name: String(data.name || ''),
        siteDomain: String(data.siteDomain || ''),
        keyPrefix: String(data.keyPrefix || ''),
        active: Boolean(data.active),
        eventCount: Number(data.eventCount) || 0,
        lastEventAt: String(data.lastEventAt || ''),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `${userPath}/connectors`);
  }

  return { plan, theme, alertSettings, shieldStates, incidents, scans, rules, chat, connectors };
}

export async function saveWorkspacePrefs(
  uid: string,
  prefs: {
    plan: PlanId;
    theme: 'light' | 'dark';
    alertSettings: AlertSettings;
  }
): Promise<void> {
  const ref = doc(db, 'users', uid);
  const cleanWebhook = prefs.alertSettings.webhookUrl.trim().startsWith('https://')
    ? clip(prefs.alertSettings.webhookUrl.trim(), 500)
    : '';

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        plan: prefs.plan,
        theme: prefs.theme,
        webhookUrl: cleanWebhook,
        notifyOnCritical: Boolean(prefs.alertSettings.notifyOnCritical),
        notifyOnHigh: Boolean(prefs.alertSettings.notifyOnHigh),
        notifyEmail: clip(prefs.alertSettings.notifyEmail.trim(), 200),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        plan: prefs.plan,
        theme: prefs.theme,
        webhookUrl: cleanWebhook,
        notifyOnCritical: Boolean(prefs.alertSettings.notifyOnCritical),
        notifyOnHigh: Boolean(prefs.alertSettings.notifyOnHigh),
        notifyEmail: clip(prefs.alertSettings.notifyEmail.trim(), 200),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

export async function saveShieldState(uid: string, shield: ShieldModule): Promise<void> {
  const id = safeId(shield.id);
  const path = `users/${uid}/shields/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'shields', id), {
      ownerId: uid,
      enabled: Boolean(shield.enabled),
      blockedCount: Math.max(0, Math.floor(shield.blockedCount || 0)),
      lastChecked: clip(shield.lastChecked, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveIncident(uid: string, inc: IncidentRecord): Promise<void> {
  const id = safeId(inc.id);
  const path = `users/${uid}/incidents/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'incidents', id), {
      ownerId: uid,
      title: clip(inc.title || 'Alerte sécurité', 200),
      source: clip(inc.source || 'inconnu', 300),
      category: inc.category,
      pillar: inc.pillar,
      severity: inc.severity,
      status: inc.status,
      timestamp: clip(inc.timestamp || new Date().toISOString(), 40),
      details: clip(inc.details || '', 2000),
      recommendedAction: clip(inc.recommendedAction || '', 600),
      isDemo: Boolean(inc.isDemo),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateIncidentStatusCloud(
  uid: string,
  incidentId: string,
  status: IncidentStatus
): Promise<void> {
  const id = safeId(incidentId);
  const path = `users/${uid}/incidents/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'incidents', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteIncidentCloud(uid: string, incidentId: string): Promise<void> {
  const id = safeId(incidentId);
  const path = `users/${uid}/incidents/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'incidents', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveScanCloud(uid: string, item: ScanHistoryItem): Promise<void> {
  const id = safeId(item.id);
  const path = `users/${uid}/scans/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'scans', id), {
      ownerId: uid,
      type: item.type,
      targetLabel: clip(item.targetLabel || 'Élément analysé', 200),
      riskScore: Math.max(0, Math.min(100, Math.round(item.result.riskScore || 0))),
      verdict: item.result.verdict,
      threatCategory: item.result.threatCategory,
      confidence: Math.max(0, Math.min(100, Math.round(item.result.confidence || 0))),
      summary: clip(item.result.summary || '', 1500),
      indicators: (item.result.indicators || []).slice(0, 10).map((ind) => ({
        label: clip(ind.label, 160),
        severity: ind.severity,
        detail: clip(ind.detail, 500),
      })),
      recommendations: (item.result.recommendations || []).slice(0, 6).map((r) => clip(r, 400)),
      analyzedAt: clip(item.result.analyzedAt || new Date().toISOString(), 40),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteScanCloud(uid: string, scanId: string): Promise<void> {
  const id = safeId(scanId);
  try {
    await deleteDoc(doc(db, 'users', uid, 'scans', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/scans/${id}`);
  }
}

export async function saveRuleCloud(uid: string, rule: MonitoringRule): Promise<void> {
  const id = safeId(rule.id);
  const path = `users/${uid}/rules/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'rules', id), {
      ownerId: uid,
      pattern: clip(rule.pattern, 180),
      kind: rule.kind,
      action: rule.action,
      enabled: Boolean(rule.enabled),
      hits: Math.max(0, Math.floor(rule.hits || 0)),
      createdDate: clip(rule.createdAt || new Date().toISOString().slice(0, 10), 20),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function toggleRuleCloud(uid: string, ruleId: string, enabled: boolean, hits: number): Promise<void> {
  const id = safeId(ruleId);
  try {
    await updateDoc(doc(db, 'users', uid, 'rules', id), {
      enabled: Boolean(enabled),
      hits: Math.max(0, Math.floor(hits || 0)),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/rules/${id}`);
  }
}

export async function deleteRuleCloud(uid: string, ruleId: string): Promise<void> {
  const id = safeId(ruleId);
  try {
    await deleteDoc(doc(db, 'users', uid, 'rules', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/rules/${id}`);
  }
}

export async function saveChatMessageCloud(uid: string, msg: ChatMessage): Promise<void> {
  const id = safeId(msg.id);
  if (!msg.text.trim()) return;
  try {
    await setDoc(doc(db, 'users', uid, 'chat', id), {
      ownerId: uid,
      role: msg.role,
      text: clip(msg.text, 12000),
      timestamp: clip(msg.timestamp || new Date().toISOString(), 40),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}/chat/${id}`);
  }
}

export async function deleteChatMessageCloud(uid: string, msgId: string): Promise<void> {
  const id = safeId(msgId);
  try {
    await deleteDoc(doc(db, 'users', uid, 'chat', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/chat/${id}`);
  }
}

export async function saveConnectorCloud(uid: string, connector: ConnectorRecord): Promise<void> {
  const id = safeId(connector.id);
  try {
    await setDoc(doc(db, 'users', uid, 'connectors', id), {
      ownerId: uid,
      name: clip(connector.name, 100),
      siteDomain: clip(connector.siteDomain, 200),
      keyPrefix: clip(connector.keyPrefix, 24),
      active: Boolean(connector.active),
      eventCount: Math.max(0, Math.floor(connector.eventCount || 0)),
      lastEventAt: clip(connector.lastEventAt || '', 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}/connectors/${id}`);
  }
}

export async function updateConnectorCloud(
  uid: string,
  connectorId: string,
  patch: { active: boolean; eventCount: number; lastEventAt: string }
): Promise<void> {
  const id = safeId(connectorId);
  try {
    await updateDoc(doc(db, 'users', uid, 'connectors', id), {
      active: Boolean(patch.active),
      eventCount: Math.max(0, Math.floor(patch.eventCount || 0)),
      lastEventAt: clip(patch.lastEventAt || '', 40),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/connectors/${id}`);
  }
}

export async function deleteConnectorCloud(uid: string, connectorId: string): Promise<void> {
  const id = safeId(connectorId);
  try {
    await deleteDoc(doc(db, 'users', uid, 'connectors', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/connectors/${id}`);
  }
}
