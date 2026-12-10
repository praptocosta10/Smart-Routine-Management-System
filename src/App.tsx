import React, { useState, useEffect, useRef } from 'react';
import { Header } from './components/Header';
import { DaysSlotsPanel } from './components/DaysSlotsPanel';
import { RoomsPanel } from './components/RoomsPanel';
import { BatchesPanel } from './components/BatchesPanel';
import { TeachersPanel } from './components/TeachersPanel';
import { CoursesPanel } from './components/CoursesPanel';
import { RoutineGrid } from './components/RoutineGrid';
import { MoveModal } from './components/MoveModal';
import { AiAssistantModal } from './components/AiAssistantModal';
import { ChatWidget } from './components/ChatWidget';
import { LoginPanel } from './components/LoginPanel';
import { UNIVERSITY_SAMPLE_PROJECT } from './data/sampleData';
import { solveRoutine } from './utils/solver';
import { AuthSession, AuthUser, ProjectState, RoutineEntry } from './types';
import { loadProjectState, saveProjectState } from './services/dbService';
import { describeSkippedBookings, sanitizeSlotBookings } from './utils/slotBooking';
import { notify } from './components/Toast';
import {
  getCurrentUser,
  readStoredToken,
  signOut as endSession,
  storeToken,
} from './services/authService';

export default function App() {
  const [state, setState] = useState<ProjectState>(() => {
    const { routine, unscheduled } = solveRoutine(UNIVERSITY_SAMPLE_PROJECT);
    return {
      ...UNIVERSITY_SAMPLE_PROJECT,
      routine,
      unscheduled,
    };
  });

  const [user, setUser] = useState<AuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [isCheckingSession, setIsCheckingSession] = useState<boolean>(true);
  const [isLoadingDb, setIsLoadingDb] = useState<boolean>(true);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Loading a project must be read-only: the state that comes back from MySQL is not an edit, so the
  // autosave that would follow it is skipped. Without this a second tab (or any stale page) rewrote the
  // whole project — including whatever preset that tab happened to hold — immediately after loading.
  const skipAutoSaveRef = useRef(false);
  // Autosave may only run once the project has actually been loaded. If the load fails the workspace still
  // holds the built-in sample preset; writing that back would replace the user's real project with a preset.
  const hasLoadedRef = useRef(false);

  // Restore a stored session before showing the workspace
  useEffect(() => {
    let isMounted = true;
    const token = readStoredToken();
    if (!token) {
      setIsCheckingSession(false);
      return () => {
        isMounted = false;
      };
    }

    getCurrentUser(token)
      .then((restoredUser) => {
        if (!isMounted) return;
        if (restoredUser) {
          setUser(restoredUser);
          setAuthToken(token);
        } else {
          storeToken(null);
        }
      })
      .catch((err) => {
        console.warn('Could not restore the previous session:', err);
        if (isMounted) storeToken(null);
      })
      .finally(() => {
        if (isMounted) setIsCheckingSession(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Load state from MySQL once a user is signed in
  useEffect(() => {
    if (!user) return;

    let isMounted = true;
    setIsLoadingDb(true);

    async function initDb() {
      try {
        const loadedState = await loadProjectState();
        if (isMounted && loadedState) {
          // Show exactly what MySQL holds. Generating here would make a plain page load rewrite the
          // project (and a project without a routine simply shows the “No Routine Generated Yet” state).
          // Saved data is re-checked against the slot booking rule: the first booking of a day + slot +
          // room is kept and a later conflicting preference is dropped.
          const { state: bookingCleanState, skipped } = sanitizeSlotBookings(loadedState);
          hasLoadedRef.current = true;
          skipAutoSaveRef.current = true;
          setState(bookingCleanState);
          if (skipped.length > 0) {
            notify(`Saved slot bookings had conflicts. ${describeSkippedBookings(skipped)}`, 'info');
          }
        }
      } catch (err) {
        // Nothing loaded, so nothing may be saved: the state on screen is only the sample preset.
        hasLoadedRef.current = false;
        setSaveError('Could not load your saved project from MySQL. Changes are not being saved.');
        console.warn('Initial MySQL load notice:', err);
      } finally {
        if (isMounted) setIsLoadingDb(false);
      }
    }
    initDb();
    return () => {
      isMounted = false;
    };
  }, [user]);

  // Automatically save project state to MySQL on every change
  useEffect(() => {
    if (isLoadingDb || !user) return; // Don't save before the workspace has loaded for this user
    if (!hasLoadedRef.current) return; // Never write the sample preset over a project that failed to load
    if (skipAutoSaveRef.current) {
      // This render came from the load above, not from a user edit.
      skipAutoSaveRef.current = false;
      return;
    }

    let isMounted = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const persist = async (attempt: number): Promise<void> => {
      const success = await saveProjectState(state);
      if (!isMounted) return;
      if (success) {
        setSaveError(null);
        setLastSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        return;
      }
      if (attempt < 2) {
        setSaveError('Could not save to MySQL. Retrying…');
        retryTimer = setTimeout(() => {
          void persist(attempt + 1);
        }, 1500);
        return;
      }
      // Never let a failed write look like a successful one: the header shows this instead of “Auto-saved”.
      setSaveError('Could not save to MySQL. Your latest changes are not stored yet.');
    };

    const saveTimer = setTimeout(() => {
      void persist(1);
    }, 300);

    return () => {
      isMounted = false;
      clearTimeout(saveTimer);
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [state, isLoadingDb, user]);

  const [activeTab, setActiveTab] = useState<string>('routine');
  const [selectedEntryToMove, setSelectedEntryToMove] = useState<RoutineEntry | null>(null);
  const [isAiModalOpen, setIsAiModalOpen] = useState<boolean>(false);

  const handleAuthenticated = (session: AuthSession) => {
    storeToken(session.token);
    setAuthToken(session.token);
    setUser(session.user);
  };

  const handleSignOut = () => {
    const token = authToken;
    storeToken(null);
    setAuthToken(null);
    setUser(null);
    setIsLoadingDb(true);
    setLastSavedAt(null);
    setSaveError(null);
    skipAutoSaveRef.current = false;
    hasLoadedRef.current = false;
    if (token) void endSession(token);
  };

  // Trigger solver algorithm
  const handleGenerateRoutine = () => {
    // Auto-generation honours the existing bookings; conflicting preferences are skipped, never stolen.
    const { state: bookingCleanState, skipped } = sanitizeSlotBookings(state);
    const { routine, unscheduled } = solveRoutine(bookingCleanState);
    setState({
      ...bookingCleanState,
      routine,
      unscheduled,
    });
    setActiveTab('routine');
    if (skipped.length > 0) notify(describeSkippedBookings(skipped), 'info');
  };

  // Move or reschedule class
  const handleConfirmMove = (entryId: string, newDay: string, newStartSlot: number) => {
    setState((prev) => ({
      ...prev,
      routine: prev.routine.map((r) =>
        r.id === entryId
          ? { ...r, day: newDay, startSlotIndex: newStartSlot, isManualOverride: true }
          : r
      ),
    }));
  };

  // Unschedule class session
  const handleUnschedule = (entryId: string) => {
    const entryToUnschedule = state.routine.find((r) => r.id === entryId);
    if (!entryToUnschedule) return;

    const course = state.courses.find((c) => c.id === entryToUnschedule.courseId);

    setState((prev) => {
      const routine = prev.routine.filter((r) => r.id !== entryId);
      if (!course) return { ...prev, routine };

      const stillScheduled = routine.filter((r) => r.courseId === course.id).length;
      const alreadyUnscheduled = prev.unscheduled.filter((u) => u.course.id === course.id).length;
      // Report the first session number that no placed class covers, instead of always saying “#1”.
      const sessionIndex = Math.min(course.sessionsPerWeek || 1, stillScheduled + alreadyUnscheduled + 1);

      return {
        ...prev,
        routine,
        unscheduled: [
          ...prev.unscheduled,
          {
            course,
            sessionIndex,
            reason: 'Unscheduled manually by administrator.',
          },
        ],
      };
    });
  };

  if (isCheckingSession) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <p className="text-sm text-slate-400">Restoring your session…</p>
      </div>
    );
  }

  if (!user) {
    return <LoginPanel onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 font-sans flex flex-col selection:bg-amber-500 selection:text-slate-950">
      
      {/* Top Bar Header */}
      <Header
        state={state}
        setState={setState}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onGenerate={handleGenerateRoutine}
        onOpenAiModal={() => setIsAiModalOpen(true)}
        lastSavedAt={lastSavedAt}
        saveError={saveError}
        user={user}
        onSignOut={handleSignOut}
      />

      {/* Main Content Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        
        {/* Step Panels */}
        {activeTab === 'days' && <DaysSlotsPanel state={state} setState={setState} />}
        {activeTab === 'rooms' && <RoomsPanel state={state} setState={setState} />}
        {activeTab === 'batches' && <BatchesPanel state={state} setState={setState} />}
        {activeTab === 'teachers' && <TeachersPanel state={state} setState={setState} />}
        {activeTab === 'courses' && <CoursesPanel state={state} setState={setState} />}
        {activeTab === 'routine' && (
          <RoutineGrid
            state={state}
            onGenerate={handleGenerateRoutine}
            onSelectEntryToMove={(entry) => setSelectedEntryToMove(entry)}
          />
        )}

      </main>

      {/* Manual Reschedule Modal — mounted per entry so it always starts from that class's own slot */}
      {selectedEntryToMove && (
        <MoveModal
          key={selectedEntryToMove.id}
          entry={selectedEntryToMove}
          state={state}
          onClose={() => setSelectedEntryToMove(null)}
          onConfirmMove={handleConfirmMove}
          onUnschedule={handleUnschedule}
        />
      )}

      {/* AI Timetable Optimizer Modal */}
      <AiAssistantModal
        state={state}
        isOpen={isAiModalOpen}
        onClose={() => setIsAiModalOpen(false)}
      />

      {/* Routine Assistant (Gemini chat) */}
      <ChatWidget state={state} setState={setState} setActiveTab={setActiveTab} />

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500 print:hidden">
        <p className="font-serif font-medium text-slate-700">
          Smart Routine Maker — Academic Class Routine &amp; Timetable Generator
        </p>
        <p className="text-[11px] text-slate-400 mt-0.5">
          Zero-conflict scheduling algorithm with teacher preference matching.
        </p>
      </footer>
    </div>
  );
}
