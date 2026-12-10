import React, { useState } from 'react';
import { X, Sparkles, Loader2, RefreshCw, CheckCircle2 } from 'lucide-react';
import { ProjectState } from '../types';

interface Props {
  state: ProjectState;
  isOpen: boolean;
  onClose: () => void;
}

export const AiAssistantModal: React.FC<Props> = ({ state, isOpen, onClose }) => {
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleAnalyze = async () => {
    setLoading(true);
    setError(null);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 75000);
    try {
      const res = await fetch('/api/ai-optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectState: state }),
        signal: controller.signal,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to analyze schedule.');
      }
      setAnalysis(data.analysis);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        setError('Gemini did not respond within 75 seconds. Please retry.');
      } else if (err instanceof TypeError) {
        setError('Could not reach the backend. Check the server and your internet connection, then retry.');
      } else {
        setError(err instanceof Error ? err.message : 'Analysis failed. Please retry.');
      }
    } finally {
      window.clearTimeout(timeout);
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
      <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] flex flex-col">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-serif font-bold text-lg text-slate-900">
                AI Schedule Audit & Optimizer
              </h3>
              <p className="text-xs text-slate-500">Powered by Gemini 3.6 Flash</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto pr-2 space-y-4 text-sm text-slate-700">
          {!analysis && !loading && !error && (
            <div className="text-center py-8 space-y-3">
              <Sparkles className="w-10 h-10 text-indigo-400 mx-auto" />
              <h4 className="font-serif font-bold text-slate-800 text-base">
                Ready to Analyze Your Academic Timetable
              </h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Gemini will inspect faculty priorities, room capacities, course durations, and unscheduled conflicts to provide actionable optimizations.
              </p>
              <button
                onClick={handleAnalyze}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs rounded-xl shadow-md transition-all active:scale-95 inline-flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4" /> Run AI Timetable Audit
              </button>
            </div>
          )}

          {loading && (
            <div className="text-center py-12 space-y-3">
              <Loader2 className="w-8 h-8 text-indigo-600 animate-spin mx-auto" />
              <p className="text-xs font-semibold text-slate-600">
                Analyzing room occupancy, faculty preferences &amp; conflict matrices...
              </p>
            </div>
          )}

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-800 p-4 rounded-xl text-xs space-y-2">
              <p className="font-bold">Error running AI audit:</p>
              <p>{error}</p>
              <button
                onClick={handleAnalyze}
                className="mt-2 text-xs text-red-700 font-semibold underline hover:text-red-900"
              >
                Try Again
              </button>
            </div>
          )}

          {analysis && !loading && (
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <span className="text-xs font-bold text-emerald-700 flex items-center gap-1.5 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Audit Complete
                </span>
                <button
                  onClick={handleAnalyze}
                  className="text-xs text-indigo-600 font-medium hover:underline flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" /> Re-Analyze
                </button>
              </div>

              <div className="prose prose-xs max-w-none text-slate-800 space-y-2 whitespace-pre-line font-sans leading-relaxed bg-slate-50 p-4 rounded-xl border border-slate-200">
                {analysis}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="pt-2 border-t border-slate-100 text-right">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-lg transition-colors"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
};
