import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';
import dns from 'dns/promises';
import net from 'net';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/ogg',
  'audio/webm',
  'audio/mp4',
  'audio/aac',
]);
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v']);
const ALLOWED_DOC_MIMES = new Set(['application/pdf']);

interface StaticSignal {
  label: string;
  severity: 'low' | 'medium' | 'high';
  detail: string;
}

// In-memory store for external connector API key hashes & ingested events
interface RegisteredConnectorKey {
  keyPrefix: string;
  hashHex: string;
  name: string;
  siteDomain: string;
  active: boolean;
}

interface IngestedEvent {
  id: string;
  keyPrefix: string;
  title: string;
  source: string;
  category: 'intrusion' | 'data_leak' | 'deepfake' | 'phishing' | 'bot';
  severity: 'low' | 'medium' | 'high' | 'critical';
  details: string;
  timestamp: string;
}

const connectorKeys = new Map<string, RegisteredConnectorKey>();
const ingestedEvents: IngestedEvent[] = [];

function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey, 'utf8').digest('hex');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

function isPrivateOrReservedIp(address: string): boolean {
  const version = net.isIP(address);
  if (version === 4) {
    const parts = address.split('.').map(Number);
    if (parts.length !== 4) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (version === 6) {
    const low = address.toLowerCase();
    if (low === '::1' || low === '::' || low.startsWith('fc') || low.startsWith('fd') || low.startsWith('fe80:')) {
      return true;
    }
    if (low.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(low.slice(7));
    }
    return false;
  }
  return true;
}

async function assertSafeWebhookUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Adresse webhook invalide.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Seules les adresses HTTPS sécurisées sont autorisées.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.localhost')
  ) {
    throw new Error('Les adresses internes ou locales sont interdites.');
  }
  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('Les adresses IP privées ou réservées sont interdites.');
    }
  } else {
    const resolved = await dns.lookup(hostname, { all: true });
    if (resolved.length === 0) {
      throw new Error('Impossible de résoudre le nom de domaine du webhook.');
    }
    for (const entry of resolved) {
      if (isPrivateOrReservedIp(entry.address)) {
        throw new Error('Le domaine cible pointe vers une adresse privée non autorisée.');
      }
    }
  }
  return parsed;
}

function analyzeUrlLexically(rawUrl: string): {
  valid: boolean;
  normalized?: string;
  signals: StaticSignal[];
  metadata?: Record<string, string | number | boolean>;
} {
  const trimmed = rawUrl.trim();
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      valid: false,
      signals: [
        {
          label: 'Format d’URL invalide',
          severity: 'medium',
          detail: 'La chaîne saisie ne correspond pas à une adresse web standard.',
        },
      ],
    };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      valid: true,
      normalized: parsed.href,
      signals: [
        {
          label: 'Protocole inhabituel',
          severity: 'high',
          detail: `Schéma détecté : ${parsed.protocol}`,
        },
      ],
    };
  }

  const signals: StaticSignal[] = [];
  const hostname = parsed.hostname.toLowerCase();
  const isIp = /^(\d{1,3}\.){3}\d{1,3}$/.test(hostname) || hostname.includes(':');
  const hasPunycode = hostname.includes('xn--');
  const subdomains = hostname.split('.').length - 2;
  const tld = hostname.split('.').pop() || '';
  const riskyTlds = new Set([
    'zip', 'mov', 'click', 'xyz', 'top', 'gq', 'tk', 'ml', 'cf', 'ga', 'support', 'security', 'rest', 'icu', 'live',
  ]);
  const urlShorteners = new Set(['bit.ly', 'tinyurl.com', 't.co', 'cutt.ly', 'is.gd', 'rb.gy', 'ow.ly']);

  if (parsed.protocol === 'http:') {
    signals.push({
      label: 'Connexion non chiffrée (HTTP)',
      severity: 'medium',
      detail: 'Le lien n’utilise pas HTTPS, exposant les échanges à une interception.',
    });
  }
  if (parsed.username || parsed.password) {
    signals.push({
      label: 'Identifiants intégrés dans l’URL',
      severity: 'high',
      detail: 'Technique courante d’usurpation permettant de masquer la vraie destination.',
    });
  }
  if (isIp) {
    signals.push({
      label: 'Adresse IP directe au lieu d’un nom de domaine',
      severity: 'high',
      detail: `L’hôte ${hostname} contourne la réputation habituelle des noms de domaine.`,
    });
  }
  if (hasPunycode) {
    signals.push({
      label: 'Nom de domaine encodé (Punycode / Homographe)',
      severity: 'high',
      detail: 'Présence de caractères internationaux encodés pouvant imiter une marque connue.',
    });
  }
  if (urlShorteners.has(hostname)) {
    signals.push({
      label: 'Lien raccourci',
      severity: 'medium',
      detail: `Le domaine ${hostname} masque l’adresse finale de destination.`,
    });
  }
  if (riskyTlds.has(tld)) {
    signals.push({
      label: `Extension de domaine à risque (.${tld})`,
      severity: 'medium',
      detail: 'Cette extension est fréquemment exploitée dans des campagnes de phishing récentes.',
    });
  }
  if (subdomains >= 3) {
    signals.push({
      label: 'Empilement excessif de sous-domaines',
      severity: 'medium',
      detail: `${subdomains} sous-domaines détectés, pratique fréquente pour noyer le domaine racine.`,
    });
  }
  if (parsed.href.length > 140) {
    signals.push({
      label: 'URL inhabituellement longue',
      severity: 'low',
      detail: `${parsed.href.length} caractères détectés, pouvant cacher des paramètres de redirection.`,
    });
  }

  return {
    valid: true,
    normalized: parsed.href,
    signals,
    metadata: {
      protocole: parsed.protocol.replace(':', ''),
      domaine: hostname,
      extension: tld,
      longueur: parsed.href.length,
      sousDomaines: Math.max(0, subdomains),
      paramètres: parsed.searchParams.size,
      ipDirecte: isIp,
      punycode: hasPunycode,
    },
  };
}

function scanTextForLeaks(text: string): StaticSignal[] {
  const signals: StaticSignal[] = [];
  const patterns: Array<{ regex: RegExp; label: string; severity: 'low' | 'medium' | 'high'; detail: string }> = [
    {
      regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
      label: 'Clé privée cryptographique exposée',
      severity: 'high',
      detail: 'Une clé privée ne doit jamais apparaître dans un fichier partagé ou transmis à une IA.',
    },
    {
      regex: /\bAKIA[0-9A-Z]{16}\b/,
      label: 'Identifiant cloud (style AWS) détecté',
      severity: 'high',
      detail: 'Chaîne ressemblant à une clé d’accès cloud permettant un accès non autorisé.',
    },
    {
      regex: /\bsk-[a-zA-Z0-9_-]{20,}\b/,
      label: 'Clé API secrète détectée',
      severity: 'high',
      detail: 'Jeton d’API détecté en clair dans le contenu soumis.',
    },
    {
      regex: /\bAIza[0-9A-Za-z_-]{35}\b/,
      label: 'Clé d’API Google détectée',
      severity: 'high',
      detail: 'Présence d’une clé d’API exposée en clair.',
    },
    {
      regex: /\b[A-Z]{2}\d{2}[ ]?(?:\d{4}[ ]?){3,6}\d{1,4}\b/,
      label: 'Numéro IBAN potentiel',
      severity: 'medium',
      detail: 'Coordonnée bancaire détectée ; risque de fuite financière ou d’ingénierie sociale.',
    },
    {
      regex: /(?:password|motdepasse|mot_de_passe|secret|token)\s*[:=]\s*["']?[^\s"']{6,}/i,
      label: 'Mot de passe ou jeton en clair',
      severity: 'high',
      detail: 'Paire clé/valeur évoquant des identifiants stockés sans chiffrement.',
    },
  ];

  for (const p of patterns) {
    if (p.regex.test(text)) {
      signals.push({ label: p.label, severity: p.severity, detail: p.detail });
    }
  }
  return signals;
}

function redactSecretsForModel(text: string): string {
  return text
    .replace(/(-----BEGIN [A-Z ]*PRIVATE KEY-----)[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----)/g, '$1[CONTENU_MASQUÉ]$2')
    .replace(/\b(AKIA[0-9A-Z]{4})[0-9A-Z]{12}\b/g, '$1••••••••••••')
    .replace(/\b(sk-[a-zA-Z0-9_-]{4})[a-zA-Z0-9_-]{16,}\b/g, '$1••••••••••••')
    .replace(/\b(AIza[0-9A-Za-z_-]{4})[0-9A-Za-z_-]{31}\b/g, '$1••••••••••••');
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'Clé API invalide ou accès refusé. Vérifiez la configuration dans Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Quota temporairement atteint. Veuillez patienter quelques instants ou vérifier votre offre API.',
    };
  }
  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 500,
      message: 'Le service d’analyse IA n’est pas configuré. Vérifiez la variable GEMINI_API_KEY dans Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: 'L’analyse IA a échoué temporairement. Veuillez réessayer dans quelques instants.',
  };
}

const SCAN_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    riskScore: {
      type: 'integer',
      description: 'Score de risque global entre 0 (aucun risque) et 100 (menace critique).',
    },
    verdict: {
      type: 'string',
      description: 'Doit être exactement "safe", "suspicious" ou "malicious".',
    },
    threatCategory: {
      type: 'string',
      description: 'Doit être exactement "intrusion", "data_leak", "deepfake", "phishing", "bot" ou "none".',
    },
    confidence: {
      type: 'integer',
      description: 'Niveau de confiance de l’analyse entre 0 et 100.',
    },
    summary: {
      type: 'string',
      description: 'Résumé clair en français (2 à 3 phrases maximum) expliquant le verdict.',
    },
    indicators: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string', description: 'Titre court de l’indice détecté.' },
          severity: { type: 'string', description: '"low", "medium" ou "high".' },
          detail: { type: 'string', description: 'Explication concise en français.' },
        },
        required: ['label', 'severity', 'detail'],
      },
    },
    recommendations: {
      type: 'array',
      items: { type: 'string' },
      description: '3 à 4 actions concrètes recommandées à l’utilisateur en français.',
    },
  },
  required: ['riskScore', 'verdict', 'threatCategory', 'confidence', 'summary', 'indicators', 'recommendations'],
};

const SCAN_SYSTEM_INSTRUCTION = `Tu es le moteur d'analyse de cybersécurité d'AI SHIELD, une plateforme universelle de protection contre :
1) Les intrusions et cyberattaques assistées par l'IA (scripts malveillants, phishing ciblé, bots, ingénierie sociale).
2) Les fuites et accès non autorisés aux données personnelles ou secrets professionnels (clés API, mots de passe, PII, prompts d'exfiltration).
3) Les deepfakes, contenus synthétiques et usurpations d'identité (images/vidéos retouchées ou générées, faux documents, voix clonées, arnaques).

Règles strictes :
- Réponds UNIQUEMENT en français naturel et précis, avec un ton calme, factuel et professionnel.
- Reste honnête sur les limites : pour une URL, précise que seule la structure de l'adresse et les signaux textuels ont été évalués (sans navigation directe). Pour une image, un audio ou une vidéo, décris précisément les indices visuels, temporels ou acoustiques observés sans inventer de certitude absolue.
- Retourne un JSON strictement conforme au schéma fourni.
- "verdict" doit être "safe" (score 0-30), "suspicious" (score 31-69) ou "malicious" (score 70-100).`;

const CHAT_SYSTEM_INSTRUCTION = `Tu es l'Assistant Cybersécurité d'AI SHIELD, un expert pédagogue et opérationnel qui protège les particuliers, les PME et les administrateurs de sites web contre les trois grandes menaces liées à l'IA :
1. Les cyberattaques et intrusions assistées par l'IA (ransomwares, bots automatisés, exploitation de failles, phishing généré par IA).
2. L'accès non autorisé aux données personnelles et les fuites de confidentialité vers des outils IA (shadow AI, exfiltration de clés/PII, autorisations excessives).
3. Les deepfakes, faux profils, usurpations vocales/vidéo et arnaques en ligne.

Consignes :
- Réponds toujours en français clair, structuré et concret.
- Privilégie des conseils immédiatement applicables (étapes numérotées courtes, listes concises).
- Ne demande jamais à l'utilisateur de coller ses vrais mots de passe ou clés API secrètes.
- Garde des réponses directes et bien calibrées.`;

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '24mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'ai-shield' });
});

// Multi-format AI security scanner (including video deepfake analysis)
app.post('/api/scan', async (req, res) => {
  try {
    const body = req.body ?? {};
    const scanType = String(body.scanType || '');
    const content = typeof body.content === 'string' ? body.content : '';
    const fileName = typeof body.fileName === 'string' ? body.fileName.slice(0, 180) : '';
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType : '';
    const fileBase64 = typeof body.fileBase64 === 'string' ? body.fileBase64 : '';

    if (!['message', 'url', 'file', 'image', 'audio', 'video'].includes(scanType)) {
      res.status(400).json({ error: 'Type d’analyse non pris en charge.' });
      return;
    }

    if ((scanType === 'message' || scanType === 'file') && !content.trim() && !fileBase64) {
      res.status(400).json({ error: 'Veuillez fournir un texte ou un fichier à analyser.' });
      return;
    }
    if (scanType === 'url' && !content.trim()) {
      res.status(400).json({ error: 'Veuillez saisir un lien (URL) à inspecter.' });
      return;
    }
    if ((scanType === 'image' || scanType === 'audio' || scanType === 'video') && !fileBase64) {
      res.status(400).json({ error: 'Veuillez importer un fichier média à analyser.' });
      return;
    }

    const staticSignals: StaticSignal[] = [];
    let urlMetadata: Record<string, string | number | boolean> | undefined;

    const inputParts: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; mime_type: string; data: string }
      | { type: 'audio'; mime_type: string; data: string }
      | { type: 'video'; mime_type: string; data: string }
      | { type: 'document'; mime_type: string; data: string }
    > = [];

    if (scanType === 'url') {
      const lexical = analyzeUrlLexically(content);
      staticSignals.push(...lexical.signals);
      urlMetadata = lexical.metadata;
      const summaryLines = lexical.signals.map((s) => `- [${s.severity}] ${s.label} : ${s.detail}`).join('\n');
      inputParts.push({
        type: 'text',
        text: `Analyse cette URL sans y accéder directement (analyse lexicale, structurelle, usurpation de marque, phishing, redirections suspectes).\nURL soumise : ${lexical.normalized || content.trim().slice(0, 500)}\nMétadonnées détectées : ${JSON.stringify(lexical.metadata || {})}\nSignaux techniques préliminaires :\n${summaryLines || '- Aucun signal lexical évident.'}`,
      });
    } else if (scanType === 'message') {
      const safeText = redactSecretsForModel(content.slice(0, 12000));
      staticSignals.push(...scanTextForLeaks(content.slice(0, 12000)));
      const leakNotes = staticSignals.map((s) => `- [${s.severity}] ${s.label} : ${s.detail}`).join('\n');
      inputParts.push({
        type: 'text',
        text: `Analyse ce message, email ou SMS pour détecter : phishing, arnaque générée par IA, urgence artificielle, usurpation d'identité, injection de prompt ou fuite de données sensibles.\n${leakNotes ? `Signaux de fuite détectés :\n${leakNotes}\n\n` : ''}Contenu (secrets éventuels masqués) :\n"""\n${safeText}\n"""`,
      });
    } else if (scanType === 'file') {
      if (fileBase64 && ALLOWED_DOC_MIMES.has(mimeType)) {
        inputParts.push({ type: 'document', mime_type: mimeType, data: fileBase64 });
        inputParts.push({
          type: 'text',
          text: `Analyse ce document PDF nommé "${fileName || 'document.pdf'}" pour détecter : falsification ou document frauduleux, phishing intégré, clauses suspectes ou exposition de données sensibles (PII, identifiants, IBAN).`,
        });
      } else {
        const safeText = redactSecretsForModel(content.slice(0, 16000));
        staticSignals.push(...scanTextForLeaks(content.slice(0, 16000)));
        const leakNotes = staticSignals.map((s) => `- [${s.severity}] ${s.label} : ${s.detail}`).join('\n');
        inputParts.push({
          type: 'text',
          text: `Analyse ce fichier texte/code/configuration nommé "${fileName || 'fichier.txt'}" pour détecter : scripts malveillants, obfuscation, portes dérobées, bots abusifs, injections ou fuites de secrets.\n${leakNotes ? `Signaux détectés en analyse statique :\n${leakNotes}\n\n` : ''}Extrait (secrets éventuels masqués) :\n"""\n${safeText}\n"""`,
        });
      }
    } else if (scanType === 'image') {
      if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
        res.status(400).json({ error: 'Format d’image non pris en charge (PNG, JPG, WebP ou GIF uniquement).' });
        return;
      }
      inputParts.push({ type: 'image', mime_type: mimeType, data: fileBase64 });
      inputParts.push({
        type: 'text',
        text: `Analyse cette image nommée "${fileName || 'image'}" afin de repérer : indices potentiels de génération ou manipulation IA (deepfake, artefacts visuels, incohérences d'éclairage/mains/texte), faux document officiel ou capture d'écran de phishing/arnaque.`,
      });
    } else if (scanType === 'audio') {
      if (!ALLOWED_AUDIO_MIMES.has(mimeType)) {
        res.status(400).json({ error: 'Format audio non pris en charge (MP3, WAV, OGG, M4A ou WebM uniquement).' });
        return;
      }
      inputParts.push({ type: 'audio', mime_type: mimeType, data: fileBase64 });
      inputParts.push({
        type: 'text',
        text: `Analyse cet enregistrement audio nommé "${fileName || 'audio'}" pour repérer : indices d'arnaque vocale (vishing), urgence ou chantage émotionnel, usurpation d'identité, et anomalies pouvant évoquer une voix synthétique ou clonée par IA.`,
      });
    } else if (scanType === 'video') {
      if (!ALLOWED_VIDEO_MIMES.has(mimeType)) {
        res.status(400).json({ error: 'Format vidéo non pris en charge (MP4, WebM ou MOV uniquement).' });
        return;
      }
      inputParts.push({ type: 'video', mime_type: mimeType, data: fileBase64 });
      inputParts.push({
        type: 'text',
        text: `Analyse cette vidéo nommée "${fileName || 'video'}" afin de repérer : indices éventuels de deepfake vidéo (désynchronisation lèvres/voix, clignements anormaux, déformations autour du visage/arrière-plan, transitions synthétiques), usurpation d'identité ou discours d'arnaque (faux investissement, fausse urgence dirigeant).`,
      });
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: SCAN_SYSTEM_INSTRUCTION,
      input: inputParts,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: SCAN_RESPONSE_SCHEMA,
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Réponse vide du moteur d’analyse IA. Veuillez réessayer.' });
      return;
    }

    const parsedResult = JSON.parse(rawText);
    const mergedIndicators = [
      ...staticSignals,
      ...(Array.isArray(parsedResult.indicators) ? parsedResult.indicators : []),
    ].slice(0, 8);

    res.json({
      riskScore: Math.max(0, Math.min(100, Number(parsedResult.riskScore) || 0)),
      verdict: ['safe', 'suspicious', 'malicious'].includes(parsedResult.verdict)
        ? parsedResult.verdict
        : 'suspicious',
      threatCategory: ['intrusion', 'data_leak', 'deepfake', 'phishing', 'bot', 'none'].includes(
        parsedResult.threatCategory
      )
        ? parsedResult.threatCategory
        : 'none',
      confidence: Math.max(0, Math.min(100, Number(parsedResult.confidence) || 75)),
      summary: typeof parsedResult.summary === 'string' ? parsedResult.summary : '',
      indicators: mergedIndicators,
      recommendations: Array.isArray(parsedResult.recommendations)
        ? parsedResult.recommendations.slice(0, 5)
        : [],
      metadata: urlMetadata || null,
      analyzedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[AI SHIELD /api/scan]', err);
    const formatted = formatGeminiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// Streaming AI cybersecurity assistant
app.post('/api/chat', async (req, res) => {
  try {
    const rawMessages = Array.isArray(req.body?.messages) ? req.body.messages : [];
    if (rawMessages.length === 0) {
      res.status(400).json({ error: 'Message manquant.' });
      return;
    }

    const sanitized = rawMessages
      .slice(-14)
      .filter(
        (m: { role?: unknown; text?: unknown }) =>
          (m?.role === 'user' || m?.role === 'assistant') &&
          typeof m?.text === 'string' &&
          m.text.trim().length > 0
      )
      .map((m: { role: 'user' | 'assistant'; text: string }) => ({
        role: m.role,
        text: m.text.trim().slice(0, 6000),
      }));

    if (sanitized.length === 0 || sanitized[sanitized.length - 1].role !== 'user') {
      res.status(400).json({ error: 'Requête de discussion invalide.' });
      return;
    }

    const inputSteps = sanitized.map((m: { role: 'user' | 'assistant'; text: string }) => {
      if (m.role === 'user') {
        return { type: 'user_input' as const, content: [{ type: 'text' as const, text: m.text }] };
      }
      return { type: 'model_output' as const, content: [{ type: 'text' as const, text: m.text }] };
    });

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const stream = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: CHAT_SYSTEM_INSTRUCTION,
      input: inputSteps,
      stream: true,
      store: false,
    });

    for await (const event of stream) {
      if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        res.write(`data: ${JSON.stringify({ text: event.delta.text })}\n\n`);
      }
    }

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (err) {
    console.error('[AI SHIELD /api/chat]', err);
    const formatted = formatGeminiError(err);
    if (!res.headersSent) {
      res.status(formatted.status).json({ error: formatted.message });
    } else {
      res.write(`data: ${JSON.stringify({ error: formatted.message })}\n\n`);
      res.end();
    }
  }
});

// Outbound HTTPS webhook notification dispatcher (SSRF-hardened)
app.post('/api/notifications/webhook', async (req, res) => {
  try {
    const body = req.body ?? {};
    const webhookUrl = typeof body.webhookUrl === 'string' ? body.webhookUrl : '';
    const title = typeof body.title === 'string' ? body.title.slice(0, 180) : 'Alerte AI SHIELD';
    const severity = typeof body.severity === 'string' ? body.severity : 'high';
    const source = typeof body.source === 'string' ? body.source.slice(0, 200) : 'AI SHIELD';
    const summary = typeof body.summary === 'string' ? body.summary.slice(0, 600) : '';

    const safeUrl = await assertSafeWebhookUrl(webhookUrl);
    const host = safeUrl.hostname.toLowerCase();

    let payload: Record<string, unknown>;
    if (host.includes('discord.com') || host.includes('discordapp.com')) {
      payload = {
        content: `**AI SHIELD [${severity.toUpperCase()}]** — ${title}\nSource : \`${source}\`\n${summary}`,
      };
    } else if (host.includes('slack.com')) {
      payload = {
        text: `*AI SHIELD [${severity.toUpperCase()}]* — ${title}\nSource : \`${source}\`\n${summary}`,
      };
    } else {
      payload = {
        service: 'ai-shield',
        severity,
        title,
        source,
        summary,
        timestamp: new Date().toISOString(),
      };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);
    try {
      const response = await fetch(safeUrl.href, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'User-Agent': 'AI-SHIELD-Webhook/1.0' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!response.ok) {
        res.status(502).json({
          error: `Le serveur webhook a répondu avec le statut ${response.status}.`,
        });
        return;
      }
      res.json({ ok: true, status: response.status });
    } finally {
      clearTimeout(timeout);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Envoi webhook impossible.';
    res.status(400).json({ error: message });
  }
});

// Website / API connector key registration (returns raw key once, stores SHA-256 hash only)
app.post('/api/connectors/keys', (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 100) : '';
  const siteDomain =
    typeof req.body?.siteDomain === 'string' ? req.body.siteDomain.trim().slice(0, 200) : '';

  if (!name || !siteDomain) {
    res.status(400).json({ error: 'Le nom et le domaine du site sont requis.' });
    return;
  }

  const rawSecret = `ais_${crypto.randomBytes(20).toString('hex')}`;
  const keyPrefix = rawSecret.slice(0, 12);
  const hashHex = hashApiKey(rawSecret);

  connectorKeys.set(keyPrefix, {
    keyPrefix,
    hashHex,
    name,
    siteDomain,
    active: true,
  });

  res.json({
    keyPrefix,
    apiKey: rawSecret,
    name,
    siteDomain,
  });
});

app.delete('/api/connectors/keys/:keyPrefix', (req, res) => {
  const prefix = String(req.params.keyPrefix || '').slice(0, 24);
  connectorKeys.delete(prefix);
  res.json({ ok: true });
});

// External website event ingestion endpoint (authenticated via X-AI-Shield-Key header)
app.post('/api/connectors/ingest', (req, res) => {
  const rawKey = req.header('x-ai-shield-key') || '';
  if (!rawKey.startsWith('ais_') || rawKey.length < 20) {
    res.status(401).json({ error: 'Clé d’ingestion manquante ou invalide.' });
    return;
  }
  const keyPrefix = rawKey.slice(0, 12);
  const record = connectorKeys.get(keyPrefix);
  if (!record || !record.active) {
    res.status(401).json({ error: 'Clé d’ingestion inconnue ou révoquée.' });
    return;
  }

  const incomingHash = hashApiKey(rawKey);
  if (!timingSafeHexEqual(incomingHash, record.hashHex)) {
    res.status(401).json({ error: 'Authentification du connecteur refusée.' });
    return;
  }

  const body = req.body ?? {};
  const allowedCategories = new Set(['intrusion', 'data_leak', 'deepfake', 'phishing', 'bot']);
  const allowedSeverities = new Set(['low', 'medium', 'high', 'critical']);

  const category = allowedCategories.has(body.category) ? body.category : 'intrusion';
  const severity = allowedSeverities.has(body.severity) ? body.severity : 'medium';
  const title =
    typeof body.title === 'string' && body.title.trim()
      ? body.title.trim().slice(0, 180)
      : `Événement reçu depuis ${record.siteDomain}`;
  const source =
    typeof body.source === 'string' && body.source.trim()
      ? body.source.trim().slice(0, 240)
      : record.siteDomain;
  const details =
    typeof body.details === 'string'
      ? body.details.trim().slice(0, 1500)
      : 'Alerte transmise automatiquement via le connecteur API.';

  const event: IngestedEvent = {
    id: `ext-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    keyPrefix,
    title,
    source,
    category,
    severity,
    details,
    timestamp: new Date().toISOString(),
  };

  ingestedEvents.unshift(event);
  if (ingestedEvents.length > 200) ingestedEvents.length = 200;

  res.status(201).json({ ok: true, eventId: event.id });
});

app.get('/api/connectors/events', (req, res) => {
  const prefixesRaw = typeof req.query.prefixes === 'string' ? req.query.prefixes : '';
  const prefixes = new Set(
    prefixesRaw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.startsWith('ais_') && s.length <= 24)
  );
  if (prefixes.size === 0) {
    res.json({ events: [] });
    return;
  }
  const matching = ingestedEvents.filter((e) => prefixes.has(e.keyPrefix)).slice(0, 50);
  res.json({ events: matching });
});

// Stripe billing endpoints (activates automatically when Secrets are configured)
app.get('/api/billing/status', (_req, res) => {
  const hasSecret = Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_SECRET_KEY.trim());
  const hasPro = Boolean(process.env.STRIPE_PRICE_PRO && process.env.STRIPE_PRICE_PRO.trim());
  const hasEnt = Boolean(
    process.env.STRIPE_PRICE_ENTERPRISE && process.env.STRIPE_PRICE_ENTERPRISE.trim()
  );
  res.json({
    configured: hasSecret && (hasPro || hasEnt),
    mode: hasSecret && (hasPro || hasEnt) ? 'stripe' : 'preview',
    pricesConfigured: { pro: hasPro, enterprise: hasEnt },
  });
});

app.post('/api/billing/checkout', async (req, res) => {
  const plan = String(req.body?.plan || '');
  if (plan !== 'pro' && plan !== 'enterprise') {
    res.status(400).json({ error: 'Formule payante invalide.' });
    return;
  }

  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  const priceId =
    plan === 'pro'
      ? process.env.STRIPE_PRICE_PRO?.trim()
      : process.env.STRIPE_PRICE_ENTERPRISE?.trim();

  if (!secretKey || !priceId) {
    res.status(503).json({
      error:
        'Le paiement Stripe n’est pas encore activé (ajoutez STRIPE_SECRET_KEY et STRIPE_PRICE_PRO dans Settings > Secrets). Vous pouvez néanmoins prévisualiser la formule dans l’espace.',
      mode: 'preview',
    });
    return;
  }

  const baseUrl = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');

  try {
    const form = new URLSearchParams({
      mode: 'subscription',
      'line_items[0][price]': priceId,
      'line_items[0][quantity]': '1',
      success_url: `${baseUrl}/?billing=success&plan=${encodeURIComponent(plan)}`,
      cancel_url: `${baseUrl}/?billing=cancel`,
    });

    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });

    const data = await stripeRes.json();
    if (!stripeRes.ok || !data?.url) {
      res.status(502).json({
        error: data?.error?.message || 'Impossible de créer la session de paiement Stripe.',
      });
      return;
    }

    res.json({ url: data.url });
  } catch (err) {
    console.error('[AI SHIELD /api/billing/checkout]', err);
    res.status(500).json({ error: 'Erreur lors de la communication avec Stripe.' });
  }
});

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Route introuvable.' });
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI SHIELD server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AI SHIELD server:', err);
  process.exit(1);
});
