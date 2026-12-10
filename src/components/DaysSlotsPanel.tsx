import React, { useState } from 'react';
import { Plus, Trash2, Calendar, Clock, Sun, Moon, Info } from 'lucide-react';
import { ProjectState, TimeSlot } from '../types';

interface Props {
  state: ProjectState;
  setState: React.Dispatch<React.SetStateAction<ProjectState>>;
}

export const DaysSlotsPanel: React.FC<Props> = ({ state, setState }) => {
  const [newDay, setNewDay] = useState('');
  const [slotLabel, setSlotLabel] = useState('');
  const [slotGroup, setSlotGroup] = useState<'morning' | 'afternoon'>('morning');

  const addDay = () => {
    const trimmed = newDay.trim();
    if (!trimmed) return;
    if (state.days.includes(trimmed)) {
      alert('Day already exists.');
      return;
    }
    setState((prev) => ({ ...prev, days: [...prev.days, trimmed] }));
    setNewDay('');
  };

  const removeDay = (index: number) => {
    setState((prev) => ({
      ...prev,
      days: prev.days.filter((_, i) => i !== index),
    }));
  };

  const addSlot = () => {
    const trimmed = slotLabel.trim();
    if (!trimmed) return;
    const newSlotItem: TimeSlot = {
      id: `slot-${Date.now()}`,
      label: trimmed,
      group: slotGroup,
    };
    setState((prev) => ({ ...prev, slots: [...prev.slots, newSlotItem] }));
    setSlotLabel('');
  };

  const removeSlot = (id: string) => {
    setState((prev) => ({
      ...prev,
      slots: prev.slots.filter((s) => s.id !== id),
    }));
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-serif text-2xl font-bold text-slate-900">Days & Time Slots</h2>
        <p className="text-sm text-slate-600 mt-1 max-w-3xl">
          Configure active class days and sequential time slot periods. Morning and afternoon groups maintain boundary protection so double-duration lab or theory classes are never split across lunch or prayer breaks.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Class Days Section */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Calendar className="w-5 h-5 text-amber-600" />
            <h3 className="font-serif font-bold text-slate-900">Active Class Days</h3>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={newDay}
              onChange={(e) => setNewDay(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addDay()}
              placeholder="e.g., Wednesday"
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50 bg-slate-50"
            />
            <button
              onClick={addDay}
              className="flex items-center gap-1 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-medium rounded-lg text-sm transition-colors shadow-sm"
            >
              <Plus className="w-4 h-4" /> Add Day
            </button>
          </div>

          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 overflow-hidden bg-slate-50/50">
            {state.days.map((day, idx) => (
              <div key={day} className="flex items-center justify-between px-4 py-2.5 bg-white hover:bg-slate-50">
                <div className="flex items-center gap-3">
                  <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-600 text-xs font-bold flex items-center justify-center">
                    {idx + 1}
                  </span>
                  <span className="font-medium text-slate-800 text-sm">{day}</span>
                </div>
                <button
                  onClick={() => removeDay(idx)}
                  className="text-slate-400 hover:text-red-600 p-1.5 rounded hover:bg-red-50 transition-colors"
                  title="Remove day"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            {state.days.length === 0 && (
              <div className="p-4 text-center text-xs text-slate-400 italic">No days configured yet.</div>
            )}
          </div>
        </div>

        {/* Time Slots Section */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Clock className="w-5 h-5 text-amber-600" />
            <h3 className="font-serif font-bold text-slate-900">Time Slot Columns</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={slotLabel}
              onChange={(e) => setSlotLabel(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addSlot()}
              placeholder="e.g. 08:20 - 09:50"
              className="sm:col-span-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50 bg-slate-50"
            />
            <select
              value={slotGroup}
              onChange={(e) => setSlotGroup(e.target.value as 'morning' | 'afternoon')}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50 bg-slate-50"
            >
              <option value="morning">Morning Session</option>
              <option value="afternoon">Afternoon Session</option>
            </select>
            <button
              onClick={addSlot}
              className="flex items-center justify-center gap-1 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-medium rounded-lg text-sm transition-colors shadow-sm"
            >
              <Plus className="w-4 h-4" /> Add Slot
            </button>
          </div>

          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 overflow-hidden bg-slate-50/50">
            {state.slots.map((s, idx) => (
              <div key={s.id} className="flex items-center justify-between px-4 py-2.5 bg-white hover:bg-slate-50">
                <div className="flex items-center gap-3">
                  <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-600 text-xs font-bold flex items-center justify-center">
                    {idx + 1}
                  </span>
                  <span className="font-semibold text-slate-800 text-sm">{s.label}</span>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                      s.group === 'morning'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-indigo-100 text-indigo-800'
                    }`}
                  >
                    {s.group === 'morning' ? <Sun className="w-3 h-3" /> : <Moon className="w-3 h-3" />}
                    {s.group}
                  </span>
                </div>
                <button
                  onClick={() => removeSlot(s.id)}
                  className="text-slate-400 hover:text-red-600 p-1.5 rounded hover:bg-red-50 transition-colors"
                  title="Remove slot"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            {state.slots.length === 0 && (
              <div className="p-4 text-center text-xs text-slate-400 italic">No slots configured yet.</div>
            )}
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900 flex items-start gap-2">
            <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p>
              Morning and Afternoon session groups ensure multi-period classes (e.g. 2-slot labs) stay on the same side of the prayer/lunch break.
            </p>
          </div>
        </div>

      </div>
    </div>
  );
};
