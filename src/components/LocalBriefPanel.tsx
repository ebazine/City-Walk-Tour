import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { BookOpen, ExternalLink, Loader2, RefreshCw, Send } from 'lucide-react';
import type { GroundingBrief, LatLng, ScheduledStop, WalkingPace } from '../types/tour';

interface LocalBriefPanelProps {
  anchorName: string;
  anchorLocation: LatLng;
  budgetMinutes: number;
  pace: WalkingPace;
  scheduledStops: ScheduledStop[];
  brief: GroundingBrief | null;
  isLoading: boolean;
  error: string | null;
  onRequestBrief: (question?: string) => void;
}

const SUGGESTED_QUESTIONS = [
  'Which segments are steepest or have stairs?',
  'Best coffee or pastry pick along this route?',
  'Good timing tips to beat crowds at these stops?',
];

export function LocalBriefPanel({
  anchorName,
  scheduledStops,
  brief,
  isLoading,
  error,
  onRequestBrief,
}: LocalBriefPanelProps) {
  const [question, setQuestion] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed) return;
    onRequestBrief(trimmed);
    setQuestion('');
  };

  return (
    <section aria-label="Google Maps Grounded Local Walking Brief" className="bg-surface border border-rule rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-rule bg-paper/55 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">
            Local Walking Brief
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">
            Grounded field notes and verified Google Maps links for {anchorName}.
          </p>
        </div>

        <button
          type="button"
          disabled={isLoading}
          onClick={() => onRequestBrief()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-forest text-surface text-xs font-medium hover:bg-forest-hover transition-colors disabled:opacity-55"
        >
          {isLoading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : brief ? (
            <RefreshCw className="w-3.5 h-3.5" />
          ) : (
            <BookOpen className="w-3.5 h-3.5" />
          )}
          <span>{brief ? 'Refresh brief' : 'Generate brief'}</span>
        </button>
      </div>

      {/* Custom question bar */}
      <div className="px-5 py-3.5 border-b border-rule bg-surface space-y-2.5">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about steep streets, sunset timing, shade, or nearby cafes…"
            className="flex-1 h-9 px-3 rounded-lg border border-rule bg-paper/60 text-xs text-ink placeholder:text-ink-soft focus:border-forest focus:outline-none"
          />
          <button
            type="submit"
            disabled={isLoading || !question.trim()}
            className="h-9 px-3 rounded-lg border border-rule bg-surface text-xs font-medium text-ink hover:border-forest hover:text-forest inline-flex items-center gap-1.5 disabled:opacity-45"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Ask</span>
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={isLoading}
              onClick={() => onRequestBrief(q)}
              className="text-ink-muted hover:text-forest hover:underline underline-offset-2 text-left disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="p-5">
        {error && (
          <div role="alert" className="mb-4 p-3 rounded-lg bg-terracotta-soft/60 text-xs text-terracotta">
            {error}
          </div>
        )}

        {isLoading && (
          <div className="py-8 flex items-center justify-center gap-2.5 text-xs text-ink-muted">
            <Loader2 className="w-4 h-4 animate-spin text-forest" />
            <span>Checking Google Maps local notes for your {scheduledStops.length || ''} stops…</span>
          </div>
        )}

        {!isLoading && !brief && !error && (
          <div className="py-8 text-center">
            <p className="font-display text-base font-medium text-ink">
              Field notes grounded in Google Maps
            </p>
            <p className="text-xs text-ink-muted mt-1 max-w-md mx-auto">
              Generate a walking brief for neighborhood terrain, ideal pacing between your stops, and direct Google Maps links & review citations.
            </p>
            <button
              type="button"
              onClick={() => onRequestBrief()}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-forest text-surface text-xs font-medium hover:bg-forest-hover"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Generate Local Brief</span>
            </button>
          </div>
        )}

        {!isLoading && brief && (
          <div className="space-y-5">
            <div className="atlas-prose">
              <ReactMarkdown>{brief.markdown}</ReactMarkdown>
            </div>

            {/* Mandatory Google Maps Grounding Sources & Review Snippets */}
            {brief.sources.length > 0 && (
              <div className="pt-4 border-t border-rule">
                <h3 className="font-sans text-xs font-semibold uppercase tracking-wider text-ink-soft mb-2.5">
                  Google Maps Sources ({brief.sources.length})
                </h3>
                <ul className="divide-y divide-rule/70">
                  {brief.sources.map((src, idx) => (
                    <li key={`${src.uri}-${idx}`} className="py-2.5 first:pt-0 last:pb-0">
                      <a
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-forest hover:underline underline-offset-2"
                      >
                        <span>{src.title}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                      {src.reviewSnippets.length > 0 && (
                        <div className="mt-1.5 space-y-1 pl-3 border-l border-rule">
                          {src.reviewSnippets.map((snippet, sIdx) => (
                            <p key={sIdx} className="text-xs text-ink-muted leading-relaxed">
                              {snippet.text && <span>“{snippet.text}”</span>}
                              {snippet.uri && (
                                <a
                                  href={snippet.uri}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="ml-1.5 text-forest underline underline-offset-2"
                                >
                                  {snippet.title || 'View review'}
                                </a>
                              )}
                            </p>
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
