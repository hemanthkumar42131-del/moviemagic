import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import type { ChatMessage, Movie } from '../types.ts';

interface AIChatWidgetProps {
  movies: Movie[];
  onSelectMovie: (movie: Movie) => void;
}

const STARTER_PROMPTS = [
  'Best Telugu or Tamil IMAX movies tonight?',
  'Which coupons save the most with snacks?',
  'Compare ticket prices across seat tiers',
];

export function AIChatWidget({ movies, onSelectMovie }: AIChatWidgetProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Welcome to Movie Magic. Ask me about movies in Telugu, Hindi, Tamil, Malayalam, or English, theatre facilities, ticket prices, active coupons, or how to book.',
      timestamp: new Date().toISOString(),
    },
  ]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const msgSeqRef = useRef(0);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open, loading]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setError(null);

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}-${++msgSeqRef.current}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = await apiRequest<{ reply: string; suggestedMovieIds: string[] }>('/api/ai/chat', {
        method: 'POST',
        body: {
          message: trimmed,
          history: nextHistory.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        },
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}-${++msgSeqRef.current}`,
          role: 'assistant',
          text: res.reply,
          timestamp: new Date().toISOString(),
          suggestedMovieIds: Array.from(new Set(res.suggestedMovieIds || [])),
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI concierge right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  return (
    <div className="fixed bottom-4 right-4 z-40 sm:bottom-6 sm:right-6">
      {open ? (
        <div
          role="dialog"
          aria-label="Movie Magic AI Assistant"
          className="animate-mm-drawer-pop flex h-[480px] max-h-[75vh] w-[calc(100vw-2rem)] sm:w-[370px] flex-col overflow-hidden rounded-xl border border-[var(--mm-border-strong)] bg-[var(--mm-surface)] shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-[var(--mm-border)] bg-[var(--mm-surface-elevated)] px-4 py-3">
            <div>
              <p className="font-display text-base font-semibold text-[var(--mm-text)]">Cinema Concierge</p>
              <p className="text-[11px] text-[var(--mm-text-subtle)]">Movies, showtimes, pricing & booking help</p>
            </div>
            <button
              type="button"
              aria-label="Close assistant"
              onClick={() => setOpen(false)}
              className="rounded-md p-1.5 text-[var(--mm-text-muted)] hover:bg-white/5 hover:text-[var(--mm-text)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div ref={scrollRef} className="flex-1 overflow-y-auto space-y-3 p-4">
            {messages.map((msg) => {
              const suggested = Array.from(new Set(msg.suggestedMovieIds || []))
                .map((id) => movies.find((m) => m.id === id))
                .filter((m): m is Movie => Boolean(m));
              return (
                <div
                  key={msg.id}
                  className={`animate-mm-msg-in flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-lg px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                      msg.role === 'user'
                        ? 'bg-[var(--mm-accent)] text-[var(--mm-accent-ink)] font-medium'
                        : 'bg-[var(--mm-surface-elevated)] text-[var(--mm-text)]'
                    }`}
                  >
                    {msg.text}
                  </div>
                  {suggested.length > 0 && (
                    <div className="mt-2 flex w-full max-w-[92%] flex-col gap-1.5">
                      {suggested.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            onSelectMovie(m);
                            setOpen(false);
                          }}
                          className="flex items-center justify-between rounded-md border border-[var(--mm-border)] bg-[var(--mm-surface-elevated)] px-3 py-2 text-left transition-colors hover:border-[var(--mm-accent)] cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[var(--mm-text)]">{m.title}</p>
                            <p className="text-[11px] text-[var(--mm-text-subtle)]">
                              {m.language} · ★ {m.rating.toFixed(1)}
                            </p>
                          </div>
                          <span className="ml-2 text-[11px] font-medium text-[var(--mm-accent-2)] shrink-0">
                            Book →
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {messages.length === 1 && (
              <div className="pt-2 space-y-1.5">
                {STARTER_PROMPTS.map((prompt, idx) => (
                  <button
                    key={prompt}
                    type="button"
                    style={{ animationDelay: `${idx * 65}ms` }}
                    onClick={() => sendMessage(prompt)}
                    className="animate-mm-fade-up block w-full rounded-md border border-[var(--mm-border)] bg-[var(--mm-surface-elevated)] px-3 py-2 text-left text-[11px] text-[var(--mm-text-muted)] transition-colors hover:border-[var(--mm-accent-2)] hover:text-[var(--mm-text)] cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {loading && (
              <div className="text-xs text-[var(--mm-text-muted)] px-1">Thinking…</div>
            )}
            {error && (
              <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                {error}
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-[var(--mm-border)] bg-[var(--mm-surface)] p-3">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about movies, seats, offers…"
              className="flex-1 rounded-md border border-[var(--mm-border)] bg-[var(--mm-bg-deep)] px-3 py-2 text-xs text-[var(--mm-text)] placeholder:text-[#655F78] focus:border-[var(--mm-accent)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send message"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[var(--mm-accent)] text-[var(--mm-accent-ink)] transition-colors hover:bg-[var(--mm-accent-hover)] disabled:opacity-40 cursor-pointer"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="animate-mm-float-gentle flex items-center gap-2 rounded-full border border-[var(--mm-border-strong)] bg-[var(--mm-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--mm-text)] shadow-xl transition-colors hover:border-[var(--mm-accent)] hover:bg-[var(--mm-surface-elevated)] cursor-pointer"
        >
          <MessageSquare className="h-4 w-4 text-[var(--mm-accent-2)]" />
          <span className="whitespace-nowrap">Ask Concierge</span>
        </button>
      )}
    </div>
  );
}
