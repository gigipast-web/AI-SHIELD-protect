import { useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Link2,
  Loader2,
  Mail,
  Mic,
  ShieldAlert,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import { CATEGORY_LABELS, formatRelativeTime } from '../data/initialState';
import type { ScanHistoryItem, ScanResult, ScanType } from '../types';

interface ScannerViewProps {
  scanHistory: ScanHistoryItem[];
  onScanComplete: (item: ScanHistoryItem) => void;
  onClearHistory: () => void;
  onAskAssistant: (contextPrompt: string) => void;
}

const SCAN_TABS: Array<{ id: ScanType; label: string; icon: typeof Mail }> = [
  { id: 'message', label: 'Message / Email', icon: Mail },
  { id: 'url', label: 'Lien (URL)', icon: Link2 },
  { id: 'file', label: 'Fichier / PDF', icon: FileText },
  { id: 'image', label: 'Image (Deepfake)', icon: ImageIcon },
  { id: 'audio', label: 'Audio (Vocal)', icon: Mic },
  { id: 'video', label: 'Vidéo (Deepfake)', icon: Video },
];

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_VIDEO_BYTES = 15 * 1024 * 1024;

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = res.indexOf(',');
      resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
    };
    reader.onerror = () => reject(new Error('Impossible de lire le fichier sélectionné.'));
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Impossible de lire le contenu texte du fichier.'));
    reader.readAsText(file);
  });
}

export function ScannerView({
  scanHistory,
  onScanComplete,
  onClearHistory,
  onAskAssistant,
}: ScannerViewProps) {
  const [scanType, setScanType] = useState<ScanType>('message');
  const [textInput, setTextInput] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [currentResult, setCurrentResult] = useState<{ label: string; type: ScanType; result: ScanResult } | null>(null);
  const [lensImgError, setLensImgError] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const resetInputs = (nextType: ScanType) => {
    setScanType(nextType);
    setErrorMsg(null);
    setSelectedFile(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    setTextInput('');
  };

  const handleFilePick = (file: File | null) => {
    setErrorMsg(null);
    if (!file) return;
    const limitBytes = scanType === 'video' ? MAX_VIDEO_BYTES : MAX_FILE_BYTES;
    if (file.size > limitBytes) {
      setErrorMsg(
        `Le fichier dépasse la limite de ${scanType === 'video' ? '15 Mo' : '8 Mo'} autorisée pour l’analyse.`
      );
      return;
    }
    setSelectedFile(file);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    if (file.type.startsWith('image/') || file.type.startsWith('video/')) {
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    handleFilePick(e.target.files?.[0] || null);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handleFilePick(e.dataTransfer.files?.[0] || null);
  };

  const fillExample = (kind: 'phishing' | 'url' | 'leak') => {
    setErrorMsg(null);
    if (kind === 'phishing') {
      setScanType('message');
      setTextInput(
        'Objet : URGENT — Suspension définitive de votre accès bancaire sous 12h\n\nBonjour,\nSuite à une tentative de connexion inhabituelle, nous avons bloqué votre carte. Merci de confirmer immédiatement votre identité et votre code SMS sur : https://securite-monbanque-verif.click/login?ref=94812\n\nSans réponse rapide, des frais de déblocage de 89 € seront appliqués.\nService Sécurité'
      );
    } else if (kind === 'url') {
      setScanType('url');
      setTextInput('http://support.mon-compte-securise.xn--p1ai.click/auth/verify?redirect=true&token=88421');
    } else {
      setScanType('file');
      setSelectedFile(null);
      setTextInput(
        [
          '# Extrait de configuration partagé par erreur',
          'DB_HOST=prod-eu.internal',
          'SERVICE_API_KEY=exemple_cle_factice_pour_test_000000',
          'ADMIN_PASSWORD=MotDePasseTemporaire2026',
          'IBAN_TRANSIT=FR7630006000011234567890189',
        ].join('\n')
      );
    }
  };

  const handleAnalyze = async () => {
    setErrorMsg(null);
    setIsAnalyzing(true);
    try {
      const payload: Record<string, string> = { scanType };
      let targetLabel = '';

      if (scanType === 'message' || scanType === 'url') {
        if (!textInput.trim()) {
          throw new Error(
            scanType === 'url'
              ? 'Veuillez saisir une URL à inspecter.'
              : 'Veuillez coller le texte du message ou de l’email à analyser.'
          );
        }
        payload.content = textInput;
        targetLabel =
          scanType === 'url'
            ? textInput.trim().slice(0, 70)
            : textInput.trim().split('\n')[0].slice(0, 64);
      } else if (scanType === 'file') {
        if (selectedFile) {
          payload.fileName = selectedFile.name;
          payload.mimeType = selectedFile.type || 'text/plain';
          targetLabel = selectedFile.name;
          if (selectedFile.type === 'application/pdf') {
            payload.fileBase64 = await readFileAsBase64(selectedFile);
          } else {
            payload.content = await readFileAsText(selectedFile);
          }
        } else if (textInput.trim()) {
          payload.fileName = 'extrait-texte.txt';
          payload.content = textInput;
          targetLabel = 'Extrait texte / configuration';
        } else {
          throw new Error('Importez un fichier (PDF, TXT, JSON, CSV, script) ou collez un extrait à vérifier.');
        }
      } else {
        if (!selectedFile) {
          throw new Error(
            scanType === 'image'
              ? 'Importez une image (PNG, JPG, WebP) à inspecter.'
              : scanType === 'video'
                ? 'Importez une vidéo (MP4, WebM, MOV) à inspecter.'
                : 'Importez un enregistrement audio (MP3, WAV, OGG, M4A) à inspecter.'
          );
        }
        payload.fileName = selectedFile.name;
        payload.mimeType = selectedFile.type;
        payload.fileBase64 = await readFileAsBase64(selectedFile);
        targetLabel = selectedFile.name;
      }

      const response = await fetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Échec de l’analyse.');
      }

      const result: ScanResult = data;
      setCurrentResult({ label: targetLabel, type: scanType, result });
      onScanComplete({
        id: `scan-${Date.now()}`,
        type: scanType,
        targetLabel,
        result,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur inattendue lors de l’analyse.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const acceptAttribute =
    scanType === 'image'
      ? 'image/png,image/jpeg,image/webp,image/gif'
      : scanType === 'audio'
        ? 'audio/mpeg,audio/wav,audio/ogg,audio/webm,audio/mp4,audio/aac'
        : scanType === 'video'
          ? 'video/mp4,video/webm,video/quicktime,video/x-m4v'
          : '.pdf,.txt,.csv,.json,.env,.js,.ts,.py,.html,.xml,.md,.log';

  const verdictStyle =
    currentResult?.result.verdict === 'malicious'
      ? {
          text: 'text-red-700 dark:text-red-400',
          bar: 'bg-red-600',
          label: 'Menace détectée',
          Icon: ShieldAlert,
        }
      : currentResult?.result.verdict === 'suspicious'
        ? {
            text: 'text-amber-700 dark:text-amber-400',
            bar: 'bg-amber-500',
            label: 'Contenu suspect',
            Icon: AlertTriangle,
          }
        : {
            text: 'text-emerald-700 dark:text-emerald-400',
            bar: 'bg-emerald-600',
            label: 'Aucun risque critique détecté',
            Icon: CheckCircle2,
          };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Input Studio */}
        <section className="lg:col-span-7 bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Scanner multi-formats
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Vérifiez un message, une adresse web, un document ou un média pour détecter phishing, fuite de secrets ou deepfake.
            </p>
          </div>

          {/* Segmented control tabs */}
          <div className="flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-800/70 rounded-lg">
            {SCAN_TABS.map(({ id, label, icon: Icon }) => {
              const active = scanType === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => resetInputs(id)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-50 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  {label}
                </button>
              );
            })}
          </div>

          {/* Text / URL input */}
          {(scanType === 'message' || scanType === 'url') && (
            <div className="space-y-2">
              <label
                htmlFor="scanner-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                {scanType === 'url'
                  ? 'Adresse web à inspecter (aucune navigation directe n’est effectuée)'
                  : 'Contenu de l’email, du SMS ou du message suspect'}
              </label>
              {scanType === 'url' ? (
                <input
                  id="scanner-input"
                  type="text"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="https://exemple-suspect.click/verification"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                />
              ) : (
                <textarea
                  id="scanner-input"
                  rows={6}
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="Collez ici un email, SMS, message LinkedIn ou WhatsApp que vous souhaitez vérifier..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 resize-y"
                />
              )}
            </div>
          )}

          {/* File / Image / Audio / Video Dropzone */}
          {(scanType === 'file' ||
            scanType === 'image' ||
            scanType === 'audio' ||
            scanType === 'video') && (
            <div className="space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
                }}
                className={`border border-dashed rounded-xl p-6 text-center transition-colors cursor-pointer ${
                  isDragging
                    ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/20'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40 hover:border-slate-400 dark:hover:border-slate-600'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={acceptAttribute}
                  onChange={handleInputChange}
                  className="sr-only"
                />
                {selectedFile ? (
                  <div className="flex flex-col items-center gap-2">
                    {previewUrl && scanType === 'image' && (
                      <img
                        src={previewUrl}
                        alt="Aperçu du fichier importé"
                        className="max-h-36 rounded-lg object-contain border border-slate-200 dark:border-slate-700 mb-1"
                      />
                    )}
                    {previewUrl && scanType === 'video' && (
                      <video
                        src={previewUrl}
                        controls
                        className="max-h-40 rounded-lg border border-slate-200 dark:border-slate-700 mb-1"
                        onClick={(e) => e.stopPropagation()}
                      />
                    )}
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {selectedFile.name}
                    </p>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {selectedFile.size > 1024 * 1024
                        ? `${(selectedFile.size / (1024 * 1024)).toFixed(2)} Mo`
                        : `${(selectedFile.size / 1024).toFixed(1)} Ko`}{' '}
                      · Cliquez pour remplacer
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <Upload className="w-6 h-6 text-slate-400" />
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      {scanType === 'image'
                        ? 'Déposez une image ou cliquez pour importer'
                        : scanType === 'audio'
                          ? 'Déposez un fichier audio ou cliquez pour importer'
                          : scanType === 'video'
                            ? 'Déposez une vidéo ou cliquez pour importer'
                            : 'Déposez un fichier (PDF, TXT, JSON, CSV, script)'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {scanType === 'image'
                        ? 'PNG, JPG, WebP ou GIF · Maximum 8 Mo'
                        : scanType === 'audio'
                          ? 'MP3, WAV, OGG, M4A ou WebM · Maximum 8 Mo'
                          : scanType === 'video'
                            ? 'MP4, WebM ou MOV · Maximum 15 Mo · Détection d’anomalies deepfake'
                            : 'Maximum 8 Mo · Recherche de fuites, scripts suspects et faux documents'}
                    </p>
                  </div>
                )}
              </div>

              {scanType === 'file' && !selectedFile && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="file-paste"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                  >
                    Ou collez directement un extrait de code ou de configuration
                  </label>
                  <textarea
                    id="file-paste"
                    rows={4}
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    placeholder="Collez un extrait .env, script ou JSON à vérifier..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2.5 text-xs font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
                  />
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 px-4 py-3 text-sm text-red-800 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {/* Action + quick tests */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Exemples :</span>
              <button
                type="button"
                onClick={() => fillExample('phishing')}
                className="underline decoration-slate-300 dark:decoration-slate-600 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
              >
                Phishing
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => fillExample('url')}
                className="underline decoration-slate-300 dark:decoration-slate-600 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
              >
                Lien douteux
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => fillExample('leak')}
                className="underline decoration-slate-300 dark:decoration-slate-600 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
              >
                Fuite de clé
              </button>
            </div>

            <button
              type="button"
              disabled={isAnalyzing}
              onClick={handleAnalyze}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 text-white dark:bg-blue-600 dark:text-white text-sm font-medium hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  Analyse en cours…
                </>
              ) : (
                <>
                  Analyser maintenant
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </>
              )}
            </button>
          </div>
        </section>

        {/* Right: Results Panel */}
        <section className="lg:col-span-5 bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl overflow-hidden">
          {isAnalyzing ? (
            <div className="p-6 space-y-4">
              <div className="h-5 w-44 rounded bg-slate-200/80 dark:bg-slate-800 animate-pulse" />
              <div className="h-12 w-full rounded-lg bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
              <div className="space-y-2.5 pt-2">
                <div className="h-4 w-full rounded bg-slate-100 dark:bg-slate-800/60 animate-pulse" />
                <div className="h-4 w-5/6 rounded bg-slate-100 dark:bg-slate-800/60 animate-pulse" />
                <div className="h-4 w-2/3 rounded bg-slate-100 dark:bg-slate-800/60 animate-pulse" />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 pt-2">
                Inspection des indices textuels, structurels et sémantiques en cours…
              </p>
            </div>
          ) : currentResult ? (
            <div className="p-6 space-y-5">
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="space-y-1 min-w-0">
                  <div className={`inline-flex items-center gap-1.5 text-sm font-semibold ${verdictStyle.text}`}>
                    <verdictStyle.Icon className="w-4 h-4 shrink-0" />
                    <span>{verdictStyle.label}</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {currentResult.label}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums">
                    {currentResult.result.riskScore}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">
                    risque / 100
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${verdictStyle.bar}`}
                    style={{ width: `${currentResult.result.riskScore}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>Catégorie : {CATEGORY_LABELS[currentResult.result.threatCategory]}</span>
                  <span>Confiance : {currentResult.result.confidence}%</span>
                </div>
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {currentResult.result.summary}
              </p>

              {currentResult.result.indicators.length > 0 && (
                <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Indices relevés
                  </h3>
                  <ul className="space-y-2.5">
                    {currentResult.result.indicators.map((ind, idx) => (
                      <li key={idx} className="text-xs space-y-0.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {ind.label}
                          </span>
                          <span
                            className={`shrink-0 font-medium ${
                              ind.severity === 'high'
                                ? 'text-red-700 dark:text-red-400'
                                : ind.severity === 'medium'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {ind.severity === 'high'
                              ? 'Élevé'
                              : ind.severity === 'medium'
                                ? 'Modéré'
                                : 'Faible'}
                          </span>
                        </div>
                        <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                          {ind.detail}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {currentResult.result.recommendations.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Actions recommandées
                  </h3>
                  <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                    {currentResult.result.recommendations.map((rec, i) => (
                      <li key={i} className="leading-relaxed">
                        {rec}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  onAskAssistant(
                    `Je viens d’analyser "${currentResult.label}" (score de risque ${currentResult.result.riskScore}/100, catégorie : ${CATEGORY_LABELS[currentResult.result.threatCategory]}). Résumé : ${currentResult.result.summary} Quelles mesures concrètes dois-je prendre en priorité ?`
                  )
                }
                className="w-full py-2.5 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
              >
                Approfondir avec l’assistant cybersécurité
              </button>
            </div>
          ) : (
            <div>
              <div className="aspect-[16/9] bg-slate-100 dark:bg-slate-800 overflow-hidden">
                {!lensImgError ? (
                  <img
                    src="/src/assets/images/scanner_lens_visual_1798190283340.jpg"
                    alt="Optique d’inspection AI SHIELD"
                    referrerPolicy="no-referrer"
                    onError={() => setLensImgError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-slate-200 to-slate-300 dark:from-slate-800 dark:to-slate-900" />
                )}
              </div>
              <div className="p-6 space-y-3">
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Prêt pour l’inspection
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Les contenus soumis sont analysés à la volée sans rétention serveur. Les clés et secrets évidents sont automatiquement masqués avant l’évaluation sémantique.
                </p>
                <div className="pt-2 space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <p>· Emails & SMS : détection d’urgence, usurpation et arnaques IA</p>
                  <p>· URL : inspection structurelle sans ouverture du site cible</p>
                  <p>· Images & audios : repérage d’artefacts synthétiques et vishing</p>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* History Table */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Historique des analyses récentes
          </h3>
          {scanHistory.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-red-700 dark:hover:text-red-400 cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              Vider l’historique
            </button>
          )}
        </div>

        {scanHistory.length === 0 ? (
          <div className="px-6 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Vos prochaines analyses apparaîtront ici et seront conservées localement dans votre navigateur.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-6 pr-4 font-medium">Élément inspecté</th>
                  <th className="py-3 px-4 font-medium">Type</th>
                  <th className="py-3 px-4 font-medium">Verdict</th>
                  <th className="py-3 px-4 font-medium text-right">Score</th>
                  <th className="py-3 pl-4 pr-6 font-medium text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {scanHistory.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() =>
                      setCurrentResult({
                        label: item.targetLabel,
                        type: item.type,
                        result: item.result,
                      })
                    }
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                  >
                    <td className="py-3 pl-6 pr-4 font-medium text-slate-900 dark:text-slate-100 truncate max-w-[320px]">
                      {item.targetLabel}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {item.type === 'message'
                        ? 'Message'
                        : item.type === 'url'
                          ? 'Lien URL'
                          : item.type === 'file'
                            ? 'Fichier'
                            : item.type === 'image'
                              ? 'Image'
                              : item.type === 'video'
                                ? 'Vidéo'
                                : 'Audio'}
                    </td>
                    <td
                      className={`py-3 px-4 text-xs font-medium whitespace-nowrap ${
                        item.result.verdict === 'malicious'
                          ? 'text-red-700 dark:text-red-400'
                          : item.result.verdict === 'suspicious'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {item.result.verdict === 'malicious'
                        ? 'Malveillant'
                        : item.result.verdict === 'suspicious'
                          ? 'Suspect'
                          : 'Sûr'}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-900 dark:text-slate-100 text-right tabular-nums whitespace-nowrap">
                      {item.result.riskScore}/100
                    </td>
                    <td className="py-3 pl-4 pr-6 font-mono text-xs text-slate-500 dark:text-slate-400 text-right tabular-nums whitespace-nowrap">
                      {formatRelativeTime(item.result.analyzedAt)}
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
