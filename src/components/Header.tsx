import React from 'react';
import { Sparkles, Calendar, Download, Upload, Printer, FileSpreadsheet, RefreshCw, Trash2, CheckCircle2, LogOut, AlertTriangle } from 'lucide-react';
import { UNIVERSITY_SAMPLE_PROJECT, HIGHSCHOOL_SAMPLE_PROJECT } from '../data/sampleData';
import { exportToCSV, exportToJSON } from '../utils/exporter';
import { AuthUser, ProjectState } from '../types';
import { describeSkippedBookings, sanitizeSlotBookings } from '../utils/slotBooking';
import { assertProjectState } from '../db/validateProjectState';
import { notify } from './Toast';

interface HeaderProps {
  state: ProjectState;
  setState: React.Dispatch<React.SetStateAction<ProjectState>>;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onGenerate: () => void;
  onOpenAiModal: () => void;
  lastSavedAt?: string | null;
  saveError?: string | null;
  user: AuthUser;
  onSignOut: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  state,
  setState,
  activeTab,
  setActiveTab,
  onGenerate,
  onOpenAiModal,
  lastSavedAt,
  saveError,
  user,
  onSignOut,
}) => {
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const tabs = [
    { id: 'days', num: '1', label: 'Days & Slots' },
    { id: 'rooms', num: '2', label: 'Rooms' },
    { id: 'batches', num: '3', label: 'Level-Terms' },
    { id: 'teachers', num: '4', label: 'Teachers' },
    { id: 'courses', num: '5', label: 'Courses' },
    { id: 'routine', num: '6', label: 'Class Routine' },
  ];

  const handleLoadSample = (preset: ProjectState) => {
    if (window.confirm(`Load preset "${preset.title}"? Current configuration will be replaced.`)) {
      const { state: presetState, skipped } = sanitizeSlotBookings(
        JSON.parse(JSON.stringify(preset)) as ProjectState,
      );
      setState(presetState);
      if (skipped.length > 0) notify(describeSkippedBookings(skipped), 'info');
    }
  };

  const handleClearAll = () => {
    if (window.confirm("Are you sure you want to clear all data and start fresh?")) {
      setState({
        title: "New Academic Timetable",
        days: ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday"],
        slots: [
          { id: "s1", label: "08:30 - 09:50", group: "morning" },
          { id: "s2", label: "09:50 - 11:10", group: "morning" },
          { id: "s3", label: "11:10 - 12:30", group: "morning" },
          { id: "s4", label: "01:30 - 02:50", group: "afternoon" },
          { id: "s5", label: "02:50 - 04:10", group: "afternoon" }
        ],
        rooms: [],
        batches: [],
        teachers: [],
        courses: [],
        routine: [],
        unscheduled: []
      });
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const loaded = JSON.parse(reader.result as string);
        if (!loaded || !Array.isArray(loaded.days) || !Array.isArray(loaded.slots)) {
          notify('Invalid project file format: it needs “days” and “slots” arrays.', 'error');
          return;
        }
        // Keep the first booking of every day + slot + room and skip the conflicting ones.
        const { state: importedState, skipped } = sanitizeSlotBookings(loaded as ProjectState);
        try {
          assertProjectState(importedState);
        } catch (error) {
          notify(
            `The project file is not valid: ${error instanceof Error ? error.message : 'unknown error'}`,
            'error',
          );
          return;
        }
        setState(importedState);
        if (skipped.length > 0) {
          notify(`Project loaded. ${describeSkippedBookings(skipped)}`, 'info');
        } else {
          notify('Project successfully loaded!', 'success');
        }
      } catch {
        notify('Failed to parse JSON project file.', 'error');
      }
    };
    reader.readAsText(file);
    if (e.target) e.target.value = '';
  };

  return (
    <header className="bg-slate-900 text-slate-100 border-b border-slate-800 shadow-md z-30 sm:sticky sm:top-0 print:hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Below `sm` the toolbar drops to its own full-width row so the primary actions stay reachable;
            on wider screens brand, toolbar and account keep the single-row layout. */}
        <div className="flex flex-wrap items-center justify-between gap-3 py-2 sm:h-16 sm:flex-nowrap sm:gap-4 sm:py-0">
          
          {/* Brand Seal & Title */}
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-amber-600 via-amber-500 to-amber-300 flex items-center justify-center shadow-inner border border-amber-300/40 shrink-0">
              <Calendar className="w-5 h-5 text-slate-950 stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <h1 className="font-serif text-lg font-bold tracking-tight text-white leading-none truncate">
                Smart Routine Maker
              </h1>
              <div className="flex items-center gap-2 mt-0.5">
                <p className="text-[11px] font-semibold text-amber-400 tracking-wider uppercase truncate">
                  Academic Timetable Generator
                </p>
                {saveError ? (
                  <span
                    title={saveError}
                    className="hidden md:inline-flex items-center gap-1 text-[10px] text-red-300 font-sans font-normal bg-red-950/60 border border-red-800/60 px-1.5 py-0.2 rounded"
                  >
                    <AlertTriangle className="w-2.5 h-2.5" />
                    Save failed
                  </span>
                ) : (
                  lastSavedAt && (
                    <span className="hidden md:inline-flex items-center gap-1 text-[10px] text-emerald-400 font-sans font-normal bg-emerald-950/60 border border-emerald-800/50 px-1.5 py-0.2 rounded">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      Auto-saved
                    </span>
                  )
                )}
              </div>
            </div>
          </div>

          {/* Preset & Action Toolbar (scrolls on narrow windows) */}
          <div className="flex items-center gap-2 overflow-x-auto py-1 min-w-0 flex-1 basis-full order-3 justify-start sm:basis-auto sm:order-none sm:justify-end">
            <div className="hidden lg:flex items-center gap-1.5 bg-slate-800/80 p-1 rounded-lg border border-slate-700/60 text-xs">
              <span className="text-slate-400 px-2 font-medium">Presets:</span>
              <button
                onClick={() => handleLoadSample(UNIVERSITY_SAMPLE_PROJECT)}
                className="px-2.5 py-1 rounded bg-slate-700 hover:bg-slate-600 text-slate-200 transition-colors font-medium text-xs whitespace-nowrap"
                title="Load Dept of CSE University Timetable"
              >
                Univ CSE
              </button>
              <button
                onClick={() => handleLoadSample(HIGHSCHOOL_SAMPLE_PROJECT)}
                className="px-2.5 py-1 rounded bg-slate-700 hover:bg-slate-600 text-slate-200 transition-colors font-medium text-xs whitespace-nowrap"
                title="Load High School Timetable"
              >
                High School
              </button>
            </div>

            <button
              onClick={onGenerate}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold text-xs shadow transition-all active:scale-95 whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5 stroke-[2.5]" />
              Generate Routine
            </button>

            <button
              onClick={onOpenAiModal}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600/90 hover:bg-indigo-500 text-white font-medium text-xs border border-indigo-400/30 transition-all whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-200" />
              AI Optimize
            </button>

            <div className="h-5 w-px bg-slate-700 hidden sm:block" />

            <button
              onClick={() => exportToJSON(state)}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
              title="Save Project (JSON)"
            >
              <Download className="w-4 h-4" />
            </button>

            <button
              onClick={() => fileInputRef.current?.click()}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors relative"
              title="Load Project (JSON)"
            >
              <Upload className="w-4 h-4" />
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                onChange={handleFileUpload}
                className="hidden"
              />
            </button>

            <button
              onClick={() => exportToCSV(state)}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors hidden sm:flex"
              title="Export CSV Schedule"
            >
              <FileSpreadsheet className="w-4 h-4" />
            </button>

            <button
              onClick={() => window.print()}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors hidden sm:flex"
              title="Print Routine / Export PDF"
            >
              <Printer className="w-4 h-4" />
            </button>

            <button
              onClick={handleClearAll}
              className="p-2 rounded-lg bg-slate-800 hover:bg-red-900/60 text-slate-400 hover:text-red-300 transition-colors ml-1"
              title="Clear All Data"
            >
              <Trash2 className="w-4 h-4" />
            </button>

          </div>

          {/* Signed-in account — kept outside the scrolling toolbar so Sign out is always visible */}
          <div className="flex items-center gap-2 pl-2 sm:pl-3 border-l border-slate-700/70 shrink-0">
            <div className="hidden md:block text-right leading-tight">
              <p className="text-[11px] font-semibold text-slate-200 max-w-[9rem] truncate">
                {user.name}
              </p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                {user.role}
              </p>
            </div>
            <button
              onClick={onSignOut}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-red-900/70 text-slate-200 hover:text-red-200 border border-slate-700/70 text-xs font-semibold whitespace-nowrap transition-colors shrink-0"
              title={`Sign out ${user.email}`}
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        </div>

        {/* Step Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1 pb-2 pt-1 border-t border-slate-800/80 scrollbar-none sm:flex-nowrap sm:overflow-x-auto">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-all whitespace-nowrap ${
                  isActive
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 font-semibold'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold ${
                    isActive ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {tab.num}
                </span>
                {tab.label}
                {tab.id === 'routine' && state.routine.length > 0 && (
                  <CheckCircle2 className="w-3 h-3 text-emerald-400 ml-0.5" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};
