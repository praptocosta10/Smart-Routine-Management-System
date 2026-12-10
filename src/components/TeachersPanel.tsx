import React, { useState } from 'react';
import { Plus, Trash2, UserCheck, Star, Info, Lock, DoorOpen } from 'lucide-react';
import { ProjectState, Teacher } from '../types';
import {
  bookingKey,
  buildBookingIndex,
  effectiveBookingRoomId,
  slotBookingAlert,
  type SlotBooking,
} from '../utils/slotBooking';
import { notify } from './Toast';

interface Props {
  state: ProjectState;
  setState: React.Dispatch<React.SetStateAction<ProjectState>>;
}

export const TeachersPanel: React.FC<Props> = ({ state, setState }) => {
  const [name, setName] = useState('');
  const [initial, setInitial] = useState('');
  const [priority, setPriority] = useState<number>(1);
  const [email, setEmail] = useState('');

  // One index for the whole panel keeps every matrix in sync with the same bookings while rendering.
  const bookingIndex = React.useMemo(() => buildBookingIndex(state), [state]);
  const hasRooms = state.rooms.length > 0;

  const addTeacher = () => {
    const trimmedName = name.trim();
    if (!trimmedName) return;

    const trimmedInitial = initial.trim() || trimmedName.split(' ').map((n) => n[0]).join('').toUpperCase();

    const newTeacher: Teacher = {
      id: `tch-${Date.now()}`,
      name: trimmedName,
      initial: trimmedInitial,
      priority,
      email: email.trim(),
      prefs: [],
    };

    setState((prev) => ({ ...prev, teachers: [...prev.teachers, newTeacher] }));
    setName('');
    setInitial('');
    setEmail('');
  };

  const removeTeacher = (id: string) => {
    const teacher = state.teachers.find((t) => t.id === id);
    const usedBy = state.courses.filter((course) => course.teacherId === id);
    if (usedBy.length > 0) {
      // Deleting the teacher would leave those courses pointing at a teacher that no longer exists.
      alert(
        `${teacher?.name ?? 'This teacher'} is still assigned to ${usedBy.length} course(s): ${usedBy
          .map((course) => course.code)
          .join(', ')}. Reassign or delete those courses first.`,
      );
      return;
    }
    // The teacher's bookings live on the teacher row, so removing it frees every booked slot immediately.
    setState((prev) => ({
      ...prev,
      teachers: prev.teachers.filter((t) => t.id !== id),
    }));
  };

  const updatePriority = (id: string, newPrio: number) => {
    setState((prev) => ({
      ...prev,
      teachers: prev.teachers.map((t) => (t.id === id ? { ...t, priority: Math.max(1, newPrio) } : t)),
    }));
  };

  /** The room shown in a teacher's selector: their booking room, or the first room as the default. */
  const selectedRoomIdFor = (teacher: Teacher): string =>
    effectiveBookingRoomId(state, teacher) ?? state.rooms[0]?.id ?? '';

  const toggleSlotPreference = (teacherId: string, day: string, slotIndex: number) => {
    const teacher = state.teachers.find((t) => t.id === teacherId);
    if (!teacher) return;

    const existingIdx = teacher.prefs.findIndex((p) => p.day === day && p.slotIndex === slotIndex);
    if (existingIdx >= 0) {
      // Clicking an owned cell unselects it and frees the slot for everybody immediately.
      setState((prev) => ({
        ...prev,
        teachers: prev.teachers.map((t) =>
          t.id === teacherId ? { ...t, prefs: t.prefs.filter((_, index) => index !== existingIdx) } : t,
        ),
      }));
      return;
    }

    const roomId = selectedRoomIdFor(teacher);
    if (!roomId) {
      notify('Add at least one room in step 2 (Rooms) before booking a slot.', 'error');
      return;
    }

    const owner = bookingIndex.get(bookingKey(day, slotIndex, roomId));
    if (owner && owner.teacherId !== teacherId) {
      // First come, first served: the click is rejected and the existing booking is untouched.
      notify(slotBookingAlert(owner), 'error');
      return;
    }

    setState((prev) => ({
      ...prev,
      teachers: prev.teachers.map((t) =>
        t.id === teacherId
          ? { ...t, prefRoomId: roomId, prefs: [...t.prefs, { day, slotIndex }] }
          : t,
      ),
    }));
  };

  const changeBookingRoom = (teacherId: string, roomId: string) => {
    const teacher = state.teachers.find((t) => t.id === teacherId);
    if (!teacher || !roomId || teacher.prefRoomId === roomId) return;

    for (const preference of teacher.prefs) {
      const owner = bookingIndex.get(bookingKey(preference.day, preference.slotIndex, roomId));
      if (owner && owner.teacherId !== teacherId) {
        notify(
          `Cannot move ${teacher.initial || teacher.name} to ${owner.roomName}: ${owner.day}, ${owner.slotLabel} is already booked by ${owner.teacherInitial || owner.teacherName}.`,
          'error',
        );
        return;
      }
    }

    setState((prev) => ({
      ...prev,
      teachers: prev.teachers.map((t) => (t.id === teacherId ? { ...t, prefRoomId: roomId } : t)),
    }));
  };

  const sortedTeachers = [...state.teachers].sort((a, b) => a.priority - b.priority);

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-serif text-2xl font-bold text-slate-900">Faculty & Priority Settings</h2>
        <p className="text-sm text-slate-600 mt-1 max-w-3xl">
          Assign teacher priority ranks (1 = highest preference priority). Use the interactive slot matrices below to mark individual teacher preferred teaching windows (1st choice, 2nd choice, etc.). Each teacher books their slots in one room: a day + time slot + room can belong to only one teacher, and the first booking always wins.
        </p>
      </div>

      {/* Add Teacher Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
          <UserCheck className="w-5 h-5 text-amber-600" />
          <h3 className="font-serif font-bold text-slate-900">Add Faculty Member</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Full Name & Title
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addTeacher()}
              placeholder="e.g. Prof. Dr. M. A. H. Khan"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50 bg-slate-50"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Initial / Code
            </label>
            <input
              type="text"
              value={initial}
              onChange={(e) => setInitial(e.target.value)}
              placeholder="e.g. MAHK"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50 bg-slate-50"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Priority Rank (1=Highest)
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                min="1"
                value={priority}
                onChange={(e) => setPriority(parseInt(e.target.value) || 1)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50 bg-slate-50"
              />
              <button
                onClick={addTeacher}
                className="flex items-center gap-1 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-medium rounded-lg text-sm transition-colors shadow-sm shrink-0"
              >
                <Plus className="w-4 h-4" /> Add
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Teachers List & Preference Grids */}
      <div className="space-y-4">
        {sortedTeachers.map((teacher) => {
          const selectedRoomId = selectedRoomIdFor(teacher);
          const selectedRoom = state.rooms.find((room) => room.id === selectedRoomId);

          return (
            <div key={teacher.id} className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
              <div className="flex items-center justify-between gap-4 flex-wrap pb-3 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-amber-600 to-amber-500 text-slate-950 font-bold text-xs flex items-center justify-center shadow-inner shrink-0">
                    #{teacher.priority}
                  </div>
                  <div>
                    <h4 className="font-semibold text-slate-900 text-base flex items-center gap-2">
                      {teacher.name}
                      <span className="text-xs font-mono bg-slate-100 text-slate-700 px-2 py-0.5 rounded border border-slate-200">
                        {teacher.initial}
                      </span>
                    </h4>
                    {teacher.email && <p className="text-xs text-slate-500">{teacher.email}</p>}
                  </div>
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex items-center gap-1.5 text-xs text-slate-600 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
                    <DoorOpen className="w-3.5 h-3.5 text-slate-400" />
                    <label htmlFor={`booking-room-${teacher.id}`} className="whitespace-nowrap">
                      Booking Room:
                    </label>
                    <select
                      id={`booking-room-${teacher.id}`}
                      value={selectedRoomId}
                      onChange={(e) => changeBookingRoom(teacher.id, e.target.value)}
                      disabled={!hasRooms}
                      title="The room this teacher's preferred slots reserve"
                      className="max-w-[9rem] rounded border border-slate-300 py-0.5 px-1 font-semibold text-slate-800 bg-white disabled:text-slate-400"
                    >
                      {hasRooms ? (
                        state.rooms.map((room) => (
                          <option key={room.id} value={room.id}>
                            {room.name}
                          </option>
                        ))
                      ) : (
                        <option value="">No rooms yet</option>
                      )}
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs text-slate-600 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
                    <span>Priority Rank:</span>
                    <input
                      type="number"
                      min="1"
                      value={teacher.priority}
                      onChange={(e) => updatePriority(teacher.id, parseInt(e.target.value) || 1)}
                      className="w-12 text-center rounded border border-slate-300 py-0.5 font-bold text-slate-800 bg-white"
                    />
                  </div>
                  <button
                    onClick={() => removeTeacher(teacher.id)}
                    className="text-slate-400 hover:text-red-600 p-1.5 rounded hover:bg-red-50 transition-colors"
                    title="Remove faculty member"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Interactive Preference Grid */}
              <div>
                <div className="flex items-center justify-between mb-2 gap-3 flex-wrap">
                  <p className="text-xs font-semibold text-slate-600 flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                    Preferred Teaching Slot Matrix
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Click slot cells in order of preference (1st, 2nd choice...). Click again to unselect.
                  </p>
                </div>

                {state.days.length > 0 && state.slots.length > 0 ? (
                  <>
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-center text-xs border-collapse">
                        <thead className="bg-slate-100 text-slate-600 font-semibold border-b border-slate-200">
                          <tr>
                            <th className="p-2 border-r border-slate-200 text-left w-24">Day</th>
                            {state.slots.map((slot) => (
                              <th key={slot.id} className="p-2 border-r border-slate-200 font-normal whitespace-nowrap">
                                {slot.label}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 bg-white">
                          {state.days.map((day) => (
                            <tr key={day}>
                              <td className="p-2 border-r border-slate-200 font-medium text-slate-700 text-left bg-slate-50">
                                {day}
                              </td>
                              {state.slots.map((slot, slotIdx) => {
                                const rank = teacher.prefs.findIndex(
                                  (p) => p.day === day && p.slotIndex === slotIdx
                                );
                                const isSelected = rank >= 0;
                                const owner: SlotBooking | undefined = isSelected
                                  ? undefined
                                  : selectedRoomId
                                    ? bookingIndex.get(bookingKey(day, slotIdx, selectedRoomId))
                                    : undefined;
                                const blockedBy = owner && owner.teacherId !== teacher.id ? owner : undefined;

                                return (
                                  <td
                                    key={slot.id}
                                    onClick={() => toggleSlotPreference(teacher.id, day, slotIdx)}
                                    aria-disabled={blockedBy ? true : undefined}
                                    title={
                                      blockedBy
                                        ? `Booked by ${blockedBy.teacherInitial || blockedBy.teacherName}`
                                        : isSelected
                                          ? `Choice ${rank + 1} — click to unselect`
                                          : selectedRoom
                                            ? `Book ${day}, ${slot.label} in ${selectedRoom.name}`
                                            : 'Add a room first'
                                    }
                                    className={`p-2 border-r border-slate-200 select-none font-bold transition-colors text-center min-w-[2.25rem] ${
                                      isSelected
                                        ? 'bg-amber-400 text-slate-950 hover:bg-amber-500 shadow-inner cursor-pointer'
                                        : blockedBy
                                          ? 'bg-slate-100 text-red-400 cursor-not-allowed'
                                          : 'hover:bg-slate-100 text-slate-300 cursor-pointer'
                                    }`}
                                  >
                                    {isSelected ? (
                                      <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-slate-900 text-amber-300 text-[10px]">
                                        {rank + 1}
                                      </span>
                                    ) : blockedBy ? (
                                      <span className="inline-flex items-center justify-center gap-0.5">
                                        <Lock className="w-3 h-3" />
                                        <span className="hidden sm:inline text-[10px]">
                                          {blockedBy.teacherInitial || blockedBy.teacherName}
                                        </span>
                                      </span>
                                    ) : (
                                      '+'
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-3 h-3 rounded-sm bg-amber-400 border border-amber-500" />
                        Your booking (choice number)
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Lock className="w-3 h-3 text-slate-400" />
                        Booked by another teacher{selectedRoom ? ` in ${selectedRoom.name}` : ''}
                      </span>
                      {!hasRooms && (
                        <span className="inline-flex items-center gap-1 text-amber-700">
                          <Info className="w-3.5 h-3.5" />
                          Add a room in step 2 to book slots.
                        </span>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs text-slate-500 flex items-center gap-2">
                    <Info className="w-4 h-4 text-slate-400" />
                    Please add days and time slots first to enable teacher slot preference ranking.
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {sortedTeachers.length === 0 && (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-400 text-sm italic">
            No faculty members added yet. Add teachers above to assign class responsibilities.
          </div>
        )}
      </div>
    </div>
  );
};
