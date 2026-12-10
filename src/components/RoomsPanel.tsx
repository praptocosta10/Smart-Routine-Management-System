import React, { useState } from 'react';
import { Plus, Trash2, DoorOpen, Users } from 'lucide-react';
import { ProjectState, Room } from '../types';

interface Props {
  state: ProjectState;
  setState: React.Dispatch<React.SetStateAction<ProjectState>>;
}

export const RoomsPanel: React.FC<Props> = ({ state, setState }) => {
  const [name, setName] = useState('');
  const [type, setType] = useState<Room['type']>('Theory');
  const [capacity, setCapacity] = useState<number>(60);

  const addRoom = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const newRoom: Room = {
      id: `rm-${Date.now()}`,
      name: trimmed,
      type,
      capacity,
    };
    setState((prev) => ({ ...prev, rooms: [...prev.rooms, newRoom] }));
    setName('');
  };

  const removeRoom = (id: string) => {
    const room = state.rooms.find((r) => r.id === id);
    const usedBy = state.courses.filter((course) => course.roomId === id);
    if (usedBy.length > 0) {
      // Deleting the room would leave those courses pointing at a room that no longer exists.
      alert(
        `Room ${room?.name ?? ''} is still assigned to ${usedBy.length} course(s): ${usedBy
          .map((course) => course.code)
          .join(', ')}. Reassign or delete those courses first.`,
      );
      return;
    }
    setState((prev) => ({
      ...prev,
      rooms: prev.rooms.filter((r) => r.id !== id),
      // A deleted room no longer backs any teacher's slot bookings.
      teachers: prev.teachers.map((t) => (t.prefRoomId === id ? { ...t, prefRoomId: undefined } : t)),
    }));
  };

  const roomTypeColors: Record<Room['type'], string> = {
    Theory: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    Lab: 'bg-teal-100 text-teal-800 border-teal-200',
    Tutorial: 'bg-purple-100 text-purple-800 border-purple-200',
    Auditorium: 'bg-amber-100 text-amber-800 border-amber-200',
    Other: 'bg-slate-100 text-slate-800 border-slate-200',
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-serif text-2xl font-bold text-slate-900">Classrooms & Laboratories</h2>
        <p className="text-sm text-slate-600 mt-1 max-w-3xl">
          Register all physical lecture halls, smart classrooms, and specialized labs. The generator ensures strict single-occupancy per room per time slot.
        </p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
          <DoorOpen className="w-5 h-5 text-amber-600" />
          <h3 className="font-serif font-bold text-slate-900">Add New Facility / Room</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Room / Lab Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addRoom()}
              placeholder="e.g. Room 407 (Smart Class)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50 bg-slate-50"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Facility Type
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as Room['type'])}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50 bg-slate-50"
            >
              <option value="Theory">Theory Hall</option>
              <option value="Lab">Computer/Hardware Lab</option>
              <option value="Tutorial">Tutorial Room</option>
              <option value="Auditorium">Auditorium</option>
              <option value="Other">Other Facility</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Capacity
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                min="1"
                value={capacity}
                onChange={(e) => setCapacity(parseInt(e.target.value) || 1)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50 bg-slate-50"
              />
              <button
                onClick={addRoom}
                className="flex items-center gap-1 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-medium rounded-lg text-sm transition-colors shadow-sm shrink-0"
              >
                <Plus className="w-4 h-4" /> Add
              </button>
            </div>
          </div>
        </div>

        {/* Room List Table */}
        <div className="overflow-x-auto rounded-lg border border-slate-200 mt-4">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-100 text-slate-600 font-medium text-xs uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="p-3">Room Name</th>
                <th className="p-3">Type</th>
                <th className="p-3">Capacity</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {state.rooms.map((room) => (
                <tr key={room.id} className="hover:bg-slate-50">
                  <td className="p-3 font-semibold text-slate-800">{room.name}</td>
                  <td className="p-3">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                        roomTypeColors[room.type]
                      }`}
                    >
                      {room.type}
                    </span>
                  </td>
                  <td className="p-3 text-slate-600">
                    <span className="flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      {room.capacity || 'N/A'} seats
                    </span>
                  </td>
                  <td className="p-3 text-right">
                    <button
                      onClick={() => removeRoom(room.id)}
                      className="text-slate-400 hover:text-red-600 p-1.5 rounded hover:bg-red-50 transition-colors"
                      title="Delete room"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {state.rooms.length === 0 && (
                <tr>
                  <td colSpan={4} className="p-6 text-center text-sm text-slate-400 italic">
                    No rooms added yet. Please add at least one classroom.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
