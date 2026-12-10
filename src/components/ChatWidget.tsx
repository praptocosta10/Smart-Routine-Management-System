import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Loader2, MessageSquare, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import type { ChatAction, ChatMessage } from '../chat/types';
import type { ProjectState } from '../types';
import { runChatAction } from '../chat/commands';
import { resolveChatAction } from '../services/chatService';

interface ChatWidgetProps {
  state: ProjectState;
  setState: React.Dispatch<React.SetStateAction<ProjectState>>;
  setActiveTab: (tab: string) => void;
}

const GREETING =
  "Hi! I'm the Routine Assistant. I can generate the routine, add rooms, teachers, level-terms or courses, move or delete classes, and clear or reset the project. What would you like to change?";

const HELP_TEXT = `Here are things you can ask me:
• "Generate a new routine"
• "What is unscheduled?"
• "Add a room called Room 501 with capacity 45"
• "Add a teacher named Dr. Rahman, priority 1"
• "Add course ICE 3143 for AKP in Lab 305 for L3T2, lab, 1 session of 2 slots"
• "Move ICE 3141 to Monday slot 2"
• "Delete course ICE 499"
• "Clear the routine" or "Reset the whole project"`;

const QUICK_PROMPTS = [
  { label: 'Generate routine', prompt: 'Generate a new routine' },
  { label: "What's unscheduled?", prompt: "What's unscheduled?" },
  { label: 'Add a room', prompt: 'Add a room called Room 501 with capacity 45' },
  { label: 'Help', prompt: 'Help' },
];

function confirmationFor(state: ProjectState, action: ChatAction): string | null {
  switch (action.type) {
    case 'clearRoutine':
      return `This will clear the routine: ${state.routine.length} scheduled and ${state.unscheduled.length} unscheduled sessions will be removed. Days, slots, rooms, teachers and courses stay. Confirm?`;
    case 'resetProject':
      return `This will reset the project and delete ${state.rooms.length} rooms, ${state.batches.length} level-terms, ${state.teachers.length} teachers and ${state.courses.length} courses. Confirm?`;
    case 'loadPreset':
      return `This will replace the current project with the ${
        action.preset === 'highschool' ? 'High School' : 'University CSE'
      } preset. Confirm?`;
    default:
      return null;
  }
}

export const ChatWidget: React.FC<ChatWidgetProps> = ({ state, setState, setActiveTab }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 'greeting', role: 'assistant', text: GREETING },
  ]);
  const [input, setInput] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [pending, setPending] = useState<{ action: ChatAction; summary: string } | null>(null);

  const stateRef = useRef(state);
  const lastPromptRef = useRef<string | null>(null);
  const messageSeqRef = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    if (!isOpen) return;
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isBusy, pending, isOpen]);

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  const pushMessage = (role: ChatMessage['role'], text: string, isError = false) => {
    messageSeqRef.current += 1;
    const message: ChatMessage = {
      id: `msg-${Date.now()}-${messageSeqRef.current}`,
      role,
      text,
      isError,
    };
    // React may invoke this updater twice in development (StrictMode); appending only
    // once keeps message ids — and therefore React keys — unique.
    setMessages((previous) =>
      previous.some((existing) => existing.id === message.id) ? previous : [...previous, message],
    );
  };

  const execute = (action: ChatAction) => {
    const result = runChatAction(stateRef.current, action);
    if (result.nextState) {
      stateRef.current = result.nextState;
      setState(result.nextState);
    }
    if (result.tab) setActiveTab(result.tab);
    const note = action.handledLocally
      ? '\n\n(Handled by the built-in command parser — no AI provider is reachable right now.)'
      : '';
    pushMessage('assistant', `${result.reply}${note}`);
  };

  const askGemini = async (prompt: string) => {
    lastPromptRef.current = prompt;
    setIsBusy(true);
    try {
      const action = await resolveChatAction(prompt, stateRef.current);
      const summary = confirmationFor(stateRef.current, action);
      if (summary) {
        setPending({ action, summary });
        pushMessage('assistant', summary);
      } else {
        execute(action);
      }
    } catch (err) {
      pushMessage(
        'assistant',
        err instanceof Error ? err.message : 'The assistant could not answer. Please retry.',
        true,
      );
    } finally {
      setIsBusy(false);
    }
  };

  const send = (raw?: string) => {
    const text = (raw ?? input).trim();
    if (!text || isBusy || pending) return;
    pushMessage('user', text);
    setInput('');
    if (/^(help|what can you do\??)$/i.test(text)) {
      pushMessage('assistant', HELP_TEXT);
      return;
    }
    void askGemini(text);
  };

  const confirmPending = () => {
    if (!pending) return;
    const action = pending.action;
    setPending(null);
    execute(action);
  };

  const cancelPending = () => {
    setPending(null);
    pushMessage('assistant', 'Cancelled — nothing was changed.');
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-expanded={isOpen}
        className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-500 to-amber-600 px-4 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-amber-900/20 transition-transform hover:from-amber-400 hover:to-amber-500 active:scale-95 print:hidden"
      >
        {isOpen ? <X className="h-5 w-5" /> : <MessageSquare className="h-5 w-5" />}
        Assistant
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Routine Assistant"
          className="fixed bottom-20 right-5 z-40 flex h-[32rem] w-[min(24rem,calc(100vw-2.5rem))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl print:hidden"
        >
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-900 px-4 py-3 text-slate-100">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-300">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="leading-tight">
                <p className="font-serif text-sm font-bold text-white">Routine Assistant</p>
                <p className="text-[10px] font-medium uppercase tracking-wider text-amber-400">Powered by AI</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close assistant"
              className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div
            aria-live="polite"
            className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-3 text-sm"
          >
            {messages.map((message, index) => {
              const isLast = index === messages.length - 1;
              return (
                <div
                  key={message.id}
                  className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3 py-2 text-xs leading-relaxed shadow-sm ${
                      message.role === 'user'
                        ? 'rounded-br-sm bg-amber-500 font-medium text-slate-950'
                        : message.isError
                          ? 'rounded-bl-sm border border-red-200 bg-red-50 text-red-800'
                          : 'rounded-bl-sm border border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    {message.isError && <AlertCircle className="mb-1 inline h-3.5 w-3.5" />}{' '}
                    {message.text}
                    {message.isError && isLast && lastPromptRef.current && !isBusy && (
                      <button
                        type="button"
                        onClick={() => void askGemini(lastPromptRef.current as string)}
                        className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-red-700 underline hover:text-red-900"
                      >
                        <RotateCcw className="h-3 w-3" /> Retry
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {isBusy && (
              <div className="flex justify-start">
                <div className="flex items-center gap-2 rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-3 py-2 text-xs text-slate-500 shadow-sm">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" />
                  Thinking…
                </div>
              </div>
            )}

            {pending && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 shadow-sm">
                <p className="font-semibold">Please confirm</p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={confirmPending}
                    className="flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white transition-colors hover:bg-amber-700"
                  >
                    <Check className="h-3.5 w-3.5" /> Confirm
                  </button>
                  <button
                    type="button"
                    onClick={cancelPending}
                    className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-600 transition-colors hover:bg-slate-100"
                  >
                    <X className="h-3.5 w-3.5" /> Cancel
                  </button>
                </div>
              </div>
            )}

            <div ref={endRef} />
          </div>

          <div className="border-t border-slate-100 bg-white px-3 pt-2">
            <div className="flex flex-wrap gap-1.5 pb-2">
              {QUICK_PROMPTS.map((quick) => (
                <button
                  key={quick.label}
                  type="button"
                  onClick={() => send(quick.prompt)}
                  disabled={isBusy || pending !== null}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {quick.label}
                </button>
              ))}
            </div>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                send();
              }}
              className="flex items-center gap-2 pb-3"
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') setIsOpen(false);
                }}
                placeholder="Ask me to change the routine…"
                disabled={isBusy || pending !== null}
                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/50 disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={isBusy || pending !== null || input.trim().length === 0}
                aria-label="Send message"
                className="flex items-center justify-center rounded-lg bg-amber-600 p-2 text-white transition-colors hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
