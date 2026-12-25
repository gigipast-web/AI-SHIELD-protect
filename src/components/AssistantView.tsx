import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Loader2, Send, Trash2 } from 'lucide-react';
import type { ChatMessage } from '../types';

interface AssistantViewProps {
  messages: ChatMessage[];
  pendingPrompt: string | null;
  onConsumePendingPrompt: () => void;
  onMessagesChange: (next: ChatMessage[]) => void;
  onMessageComplete?: (msg: ChatMessage) => void;
  onClearChat: () => void;
}

const SUGGESTED_PROMPTS = [
  'Comment vérifier si un appel vocal ou une vidéo est un deepfake IA ?',
  'Quelles règles mettre en place pour bloquer les robots IA sur mon site web ?',
  'Je pense avoir cliqué sur un lien de phishing, que faire immédiatement ?',
  'Comment éviter que mes équipes envoient des données sensibles à des IA externes ?',
];

function renderInlineFormatting(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-slate-50">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[12px] text-slate-800 dark:text-slate-200"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function SafeMessageBody({ text }: { text: string }) {
  const lines = text.split('\n');
  const blocks: ReactNode[] = [];
  let listItems: string[] = [];
  let listType: 'ul' | 'ol' | null = null;

  const flushList = (keyPrefix: number) => {
    if (!listType || listItems.length === 0) return;
    const Tag = listType;
    blocks.push(
      <Tag
        key={`list-${keyPrefix}`}
        className={`space-y-1 pl-5 my-2 ${listType === 'ul' ? 'list-disc' : 'list-decimal'}`}
      >
        {listItems.map((item, idx) => (
          <li key={idx} className="leading-relaxed">
            {renderInlineFormatting(item)}
          </li>
        ))}
      </Tag>
    );
    listItems = [];
    listType = null;
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(idx);
      return;
    }
    const ulMatch = line.match(/^[-*•]\s+(.*)$/);
    const olMatch = line.match(/^\d+\.\s+(.*)$/);
    if (ulMatch) {
      if (listType !== 'ul') flushList(idx);
      listType = 'ul';
      listItems.push(ulMatch[1]);
      return;
    }
    if (olMatch) {
      if (listType !== 'ol') flushList(idx);
      listType = 'ol';
      listItems.push(olMatch[1]);
      return;
    }
    flushList(idx);
    if (line.startsWith('### ')) {
      blocks.push(
        <h4 key={idx} className="font-semibold text-slate-900 dark:text-slate-100 mt-3 mb-1">
          {renderInlineFormatting(line.slice(4))}
        </h4>
      );
    } else if (line.startsWith('## ')) {
      blocks.push(
        <h3 key={idx} className="font-semibold text-base text-slate-900 dark:text-slate-100 mt-3 mb-1">
          {renderInlineFormatting(line.slice(3))}
        </h3>
      );
    } else {
      blocks.push(
        <p key={idx} className="leading-relaxed my-1.5">
          {renderInlineFormatting(line)}
        </p>
      );
    }
  });
  flushList(lines.length);

  return <div className="text-sm">{blocks}</div>;
}

export function AssistantView({
  messages,
  pendingPrompt,
  onConsumePendingPrompt,
  onMessagesChange,
  onMessageComplete,
  onClearChat,
}: AssistantViewProps) {
  const [draft, setDraft] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const messagesRef = useRef<ChatMessage[]>(messages);
  messagesRef.current = messages;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  const sendMessage = async (textToSend: string) => {
    const cleaned = textToSend.trim();
    if (!cleaned || isStreaming) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: cleaned,
      timestamp: new Date().toISOString(),
    };
    const assistantId = `a-${Date.now()}`;
    const placeholderMsg: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      text: '',
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messagesRef.current, userMsg];
    onMessagesChange([...nextHistory, placeholderMsg]);
    setDraft('');
    setIsStreaming(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || 'Impossible de contacter l’assistant cybersécurité.');
      }

      if (!response.body) {
        throw new Error('Flux de réponse indisponible.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let accumulated = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const evt of events) {
          const line = evt.trim();
          if (!line.startsWith('data:')) continue;
          const payloadStr = line.slice(5).trim();
          if (!payloadStr) continue;
          const parsed = JSON.parse(payloadStr);
          if (parsed.error) {
            throw new Error(parsed.error);
          }
          if (parsed.text) {
            accumulated += parsed.text;
            onMessagesChange([
              ...nextHistory,
              {
                id: assistantId,
                role: 'assistant',
                text: accumulated,
                timestamp: placeholderMsg.timestamp,
              },
            ]);
          }
        }
      }
      if (accumulated.trim()) {
        onMessageComplete?.({
          id: assistantId,
          role: 'assistant',
          text: accumulated,
          timestamp: placeholderMsg.timestamp,
        });
      }
    } catch (err) {
      const errorText =
        err instanceof Error ? err.message : 'Une erreur est survenue pendant la réponse.';
      onMessagesChange([
        ...nextHistory,
        {
          id: assistantId,
          role: 'assistant',
          text: errorText,
          timestamp: placeholderMsg.timestamp,
          error: true,
        },
      ]);
    } finally {
      setIsStreaming(false);
    }
  };

  useEffect(() => {
    if (pendingPrompt && !isStreaming) {
      const prompt = pendingPrompt;
      onConsumePendingPrompt();
      void sendMessage(prompt);
    }
  }, [pendingPrompt]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(draft);
  };

  return (
    <div className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl flex flex-col h-[calc(100vh-148px)] min-h-[540px] max-h-[820px] overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Assistant Cybersécurité
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Conseils opérationnels sur les attaques IA, la confidentialité des données et les deepfakes. Ne partagez jamais de mots de passe réels.
          </p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClearChat}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-red-700 dark:hover:text-red-400 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            Nouvelle discussion
          </button>
        )}
      </div>

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
        {messages.length === 0 ? (
          <div className="max-w-2xl mx-auto py-8 space-y-6">
            <div className="space-y-2">
              <h3 className="text-xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight text-balance">
                Comment puis-je vous aider à sécuriser votre activité aujourd’hui ?
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Décrivez une situation suspecte, une question de configuration réseau ou un doute sur une image, un lien ou un email.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SUGGESTED_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendMessage(prompt)}
                  className="text-left p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 text-sm text-slate-700 dark:text-slate-300 transition-colors cursor-pointer leading-relaxed"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-5">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`rounded-xl px-4 py-3 max-w-[88%] sm:max-w-[80%] ${
                    msg.role === 'user'
                      ? 'bg-slate-900 text-white dark:bg-blue-600'
                      : msg.error
                        ? 'bg-red-50/90 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 text-red-800 dark:text-red-300'
                        : 'bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                  ) : msg.text ? (
                    <SafeMessageBody text={msg.text} />
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      Rédaction en cours…
                    </div>
                  )}
                </div>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 shrink-0"
      >
        <div className="max-w-3xl mx-auto flex items-end gap-2.5">
          <textarea
            rows={1}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendMessage(draft);
              }
            }}
            placeholder="Posez une question de cybersécurité (Entrée pour envoyer)…"
            className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 resize-none max-h-32"
          />
          <button
            type="submit"
            disabled={isStreaming || !draft.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-slate-900 text-white dark:bg-blue-600 text-sm font-medium hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-50 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            {isStreaming ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span className="hidden sm:inline">Envoyer</span>
          </button>
        </div>
      </form>
    </div>
  );
}
