import React, { useState } from 'react';
import { RefreshCw, AlertTriangle, Filter, Calendar, User, DoorOpen, GraduationCap, CheckCircle } from 'lucide-react';
import { ProjectState, RoutineEntry, CourseType } from '../types';

interface Props {
  state: ProjectState;
  onGenerate: () => void;
  onSelectEntryToMove: (entry: RoutineEntry) => void;
}

export const RoutineGrid: React.FC<Props> = ({ state, onGenerate, onSelectEntryToMove }) => {
  const [viewMode, setViewMode] = useState<'master' | 'teacher' | 'room' | 'batch'>('master');
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>('');
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const [selectedBatchId, setSelectedBatchId] = useState<string>('');

  // Default filter selections
  React.useEffect(() => {
    if (!selectedTeacherId && state.teachers.length > 0) setSelectedTeacherId(state.teachers[0].id);
    if (!selectedRoomId && state.rooms.length > 0) setSelectedRoomId(state.rooms[0].id);
    if (!selectedBatchId && state.batches.length > 0) setSelectedBatchId(state.batches[0].id);
  }, [state.teachers, state.rooms, state.batches]);

  const courseTypeChips: Record<CourseType, { bg: string; text: string; border: string }> = {
    theory: { bg: 'bg-emerald-50 hover:bg-emerald-100', text: 'text-emerald-900', border: 'border-emerald-300' },
    lab: { bg: 'bg-teal-50 hover:bg-teal-100', text: 'text-teal-900', border: 'border-teal-300' },
    tutorial: { bg: 'bg-purple-50 hover:bg-purple-100', text: 'text-purple-900', border: 'border-purple-300' },
    project: { bg: 'bg-amber-50 hover:bg-amber-100', text: 'text-amber-900', border: 'border-amber-300' },
    other: { bg: 'bg-slate-100 hover:bg-slate-200', text: 'text-slate-900', border: 'border-slate-300' },
  };

  const isScheduleEmpty = state.routine.length === 0;

  return (
    <div className="space-y-6">
      {/* Title & Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4 print:border-none">
        <div>
          <h2 className="font-serif text-2xl font-bold text-slate-900">{state.title}</h2>
          <p className="text-sm text-slate-600 mt-0.5 print:hidden">
            Click any scheduled class card to manually reschedule or unschedule it.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap print:hidden">
          <button
            onClick={onGenerate}
            className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold text-xs rounded-lg shadow-sm transition-all active:scale-95"
          >
            <RefreshCw className="w-3.5 h-3.5 stroke-[2.5]" />
            Re-Generate Schedule
          </button>
        </div>
      </div>

      {/* Unscheduled Conflict Warning */}
      {state.unscheduled.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-900 space-y-2 shadow-sm print:hidden">
          <div className="flex items-center gap-2 text-sm font-bold text-red-800">
            <AlertTriangle className="w-4 h-4 text-red-600" />
            <span>
              {state.unscheduled.length} Course Session{state.unscheduled.length > 1 ? 's' : ''} Could Not Be Placed Automatically:
            </span>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {state.unscheduled.map((u, idx) => {
              const teacher = state.teachers.find((t) => t.id === u.course.teacherId);
              return (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md bg-white border border-red-200 text-red-800 shadow-2xs font-medium"
                >
                  <strong className="font-bold">{u.course.code}</strong> (Session #{u.sessionIndex}) - {teacher?.initial || 'No Teacher'}
                </span>
              );
            })}
          </div>
          <p className="text-xs text-red-700/80 pt-1">
            Tip: Try adding more rooms, adding extra time slots, or relaxing teacher preference constraints.
          </p>
        </div>
      )}

      {/* View Mode Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-xl border border-slate-200 shadow-xs print:hidden">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider px-2 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" /> View:
          </span>
          <button
            onClick={() => setViewMode('master')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              viewMode === 'master'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Master Timetable
          </button>
          <button
            onClick={() => setViewMode('batch')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              viewMode === 'batch'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            By Level-Term
          </button>
          <button
            onClick={() => setViewMode('teacher')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              viewMode === 'teacher'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            By Faculty
          </button>
          <button
            onClick={() => setViewMode('room')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              viewMode === 'room'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            By Room
          </button>
        </div>

        {/* Filter Dropdown */}
        {viewMode === 'teacher' && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-medium">Select Faculty:</span>
            <select
              value={selectedTeacherId}
              onChange={(e) => setSelectedTeacherId(e.target.value)}
              className="text-xs rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-800 bg-slate-50 focus:outline-none"
            >
              {state.teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.initial})
                </option>
              ))}
            </select>
          </div>
        )}

        {viewMode === 'room' && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-medium">Select Room:</span>
            <select
              value={selectedRoomId}
              onChange={(e) => setSelectedRoomId(e.target.value)}
              className="text-xs rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-800 bg-slate-50 focus:outline-none"
            >
              {state.rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {viewMode === 'batch' && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-medium">Select Level-Term:</span>
            <select
              value={selectedBatchId}
              onChange={(e) => setSelectedBatchId(e.target.value)}
              className="text-xs rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-800 bg-slate-50 focus:outline-none"
            >
              {state.batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Main Timetable Display */}
      {isScheduleEmpty ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center space-y-3">
          <Calendar className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="text-lg font-serif font-bold text-slate-800">No Routine Generated Yet</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Click <strong>Generate Routine</strong> above or load one of our pre-built sample department presets.
          </p>
          <button
            onClick={onGenerate}
            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-medium text-xs rounded-lg shadow-sm transition-colors"
          >
            Generate Schedule Now
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900 text-white font-semibold text-center border-b border-slate-800">
                  <th className="p-3 border-r border-slate-800 w-24">Day</th>
                  <th className="p-3 border-r border-slate-800 w-28">Cohort / Batch</th>
                  {state.slots.map((slot) => (
                    <th key={slot.id} className="p-3 border-r border-slate-800 min-w-[130px]">
                      {slot.label}
                      <span className="block text-[10px] text-amber-300 font-normal uppercase mt-0.5">
                        {slot.group}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {state.days.map((day) => {
                  // Filter cohorts based on view mode
                  const displayBatches = viewMode === 'batch'
                    ? state.batches.filter((b) => b.id === selectedBatchId)
                    : state.batches;

                  if (!displayBatches.length) return null;

                  return displayBatches.map((batch, batchIdx) => (
                    <tr key={`${day}-${batch.id}`} className="hover:bg-slate-50/50">
                      {/* Day Column spanned across cohorts */}
                      {batchIdx === 0 && (
                        <td
                          rowSpan={displayBatches.length}
                          className="p-3 border-r-2 border-amber-500/80 font-serif font-bold text-slate-900 text-sm text-center bg-slate-100/80 align-middle writing-mode-vertical sm:writing-mode-horizontal"
                        >
                          {day}
                        </td>
                      )}

                      {/* Cohort Name */}
                      <td className="p-2.5 border-r border-slate-200 font-bold text-slate-800 bg-slate-50 align-middle text-center">
                        {batch.name}
                      </td>

                      {/* Time Slot Cells */}
                      {(() => {
                        const cells = [];
                        let skipCount = 0;

                        for (let slotIdx = 0; slotIdx < state.slots.length; slotIdx++) {
                          if (skipCount > 0) {
                            skipCount--;
                            continue;
                          }

                          // Find entry starting at or covering this slot for this batch
                          const entry = state.routine.find((r) => {
                            if (r.day !== day) return false;
                            if (slotIdx < r.startSlotIndex || slotIdx >= r.startSlotIndex + r.durationSlots) return false;

                            const course = state.courses.find((c) => c.id === r.courseId);
                            if (!course || course.batchId !== batch.id) return false;

                            // Apply View Mode Filters
                            if (viewMode === 'teacher' && course.teacherId !== selectedTeacherId) return false;
                            if (viewMode === 'room' && course.roomId !== selectedRoomId) return false;

                            return true;
                          });

                          if (entry && entry.startSlotIndex === slotIdx) {
                            const course = state.courses.find((c) => c.id === entry.courseId);
                            const teacher = state.teachers.find((t) => t.id === course?.teacherId);
                            const room = state.rooms.find((rm) => rm.id === course?.roomId);
                            const chipStyle = courseTypeChips[course?.type || 'other'];

                            cells.push(
                              <td
                                key={slotIdx}
                                colSpan={entry.durationSlots}
                                className="p-1.5 border-r border-slate-200 align-middle"
                              >
                                <button
                                  onClick={() => onSelectEntryToMove(entry)}
                                  className={`w-full text-left p-2 rounded-lg border shadow-xs transition-all hover:scale-[1.01] ${chipStyle.bg} ${chipStyle.border} ${chipStyle.text}`}
                                >
                                  <div className="font-bold text-xs tracking-tight flex items-center justify-between">
                                    <span>{course?.code}</span>
                                    {entry.durationSlots > 1 && (
                                      <span className="text-[10px] px-1 rounded bg-black/10 font-mono font-semibold">
                                        {entry.durationSlots}Slots
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] opacity-90 truncate mt-0.5 font-medium">
                                    {teacher?.initial || teacher?.name} • {room?.name}
                                  </div>
                                </button>
                              </td>
                            );
                            skipCount = entry.durationSlots - 1;
                          } else if (!entry) {
                            cells.push(
                              <td
                                key={slotIdx}
                                className="p-2 border-r border-slate-200 text-center text-slate-300 hover:bg-slate-50 transition-colors"
                              >
                                -
                              </td>
                            );
                          }
                        }
                        return cells;
                      })()}
                    </tr>
                  ));
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Routine Legend */}
      <div className="flex items-center gap-4 flex-wrap text-xs text-slate-600 pt-2 border-t border-slate-200 print:hidden">
        <span className="font-semibold text-slate-800">Legend:</span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-emerald-200 border border-emerald-400" /> Theory
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-teal-200 border border-teal-400" /> Lab / Practical
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-purple-200 border border-purple-400" /> Tutorial
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-amber-200 border border-amber-400" /> Project / Thesis
        </span>
      </div>
    </div>
  );
};
