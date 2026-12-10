import React, { useState } from 'react';
import { X, Calendar, Clock, AlertCircle, Trash2, ArrowRight } from 'lucide-react';
import { ProjectState, RoutineEntry } from '../types';
import { validateMove } from '../utils/solver';

interface Props {
  entry: RoutineEntry | null;
  state: ProjectState;
  onClose: () => void;
  onConfirmMove: (entryId: string, newDay: string, newStartSlot: number) => void;
  onUnschedule: (entryId: string) => void;
}

export const MoveModal: React.FC<Props> = ({
  entry,
  state,
  onClose,
  onConfirmMove,
  onUnschedule,
}) => {
  if (!entry) return null;

  const course = state.courses.find((c) => c.id === entry.courseId);
  const teacher = state.teachers.find((t) => t.id === course?.teacherId);
  const room = state.rooms.find((r) => r.id === course?.roomId);
  const batch = state.batches.find((b) => b.id === course?.batchId);

  const [selectedDay, setSelectedDay] = useState<string>(entry.day);
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number>(entry.startSlotIndex);

  const validation = validateMove(state, entry.id, selectedDay, selectedSlotIndex);

  const handleSave = () => {
    if (!validation.valid) return;
    onConfirmMove(entry.id, selectedDay, selectedSlotIndex);
    onClose();
  };

  const handleRemove = () => {
    if (window.confirm(`Unschedule session for ${course?.code}?`)) {
      onUnschedule(entry.id);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-5">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-serif font-bold text-lg text-slate-900">
              Reschedule Class Session
            </h3>
            <p className="text-xs text-slate-500">{course?.code} - {course?.title}</p>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current Details */}
        <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1 text-xs text-slate-700">
          <div><strong>Faculty:</strong> {teacher?.name} ({teacher?.initial})</div>
          <div><strong>Room:</strong> {room?.name}</div>
          <div><strong>Level-Term:</strong> {batch?.name}</div>
          <div><strong>Duration:</strong> {entry.durationSlots} slot(s)</div>
        </div>

        {/* Target Slot Selection */}
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
              Select Target Day
            </label>
            <select
              value={selectedDay}
              onChange={(e) => setSelectedDay(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
            >
              {state.days.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
              Select Starting Time Slot
            </label>
            <select
              value={selectedSlotIndex}
              onChange={(e) => setSelectedSlotIndex(parseInt(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
            >
              {state.slots.map((s, idx) => (
                <option key={s.id} value={idx}>
                  {s.label} ({s.group})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Real-time Conflict Diagnostics */}
        {!validation.valid ? (
          <div className="bg-red-50 border border-red-200 p-3 rounded-xl text-xs text-red-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <p className="font-medium">{validation.conflictReason}</p>
          </div>
        ) : (
          <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <p className="font-semibold">Slot is clear and conflict-free!</p>
          </div>
        )}

        {/* Modal Actions */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-100 gap-2">
          <button
            onClick={handleRemove}
            className="flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 border border-red-200 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" /> Unschedule
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={!validation.valid}
              className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg shadow-sm transition-all ${
                validation.valid
                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 active:scale-95'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
              }`}
            >
              Move Class <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
