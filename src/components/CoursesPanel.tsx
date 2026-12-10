import React, { useState } from 'react';
import { Plus, Trash2, BookOpen, User, DoorOpen, GraduationCap, Clock } from 'lucide-react';
import { ProjectState, Course, CourseType } from '../types';

interface Props {
  state: ProjectState;
  setState: React.Dispatch<React.SetStateAction<ProjectState>>;
}

export const CoursesPanel: React.FC<Props> = ({ state, setState }) => {
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [roomId, setRoomId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [type, setType] = useState<CourseType>('theory');
  const [sessionsPerWeek, setSessionsPerWeek] = useState<number>(2);
  const [durationSlots, setDurationSlots] = useState<number>(1);

  // Default selection helpers
  React.useEffect(() => {
    if (!teacherId && state.teachers.length > 0) setTeacherId(state.teachers[0].id);
    if (!roomId && state.rooms.length > 0) setRoomId(state.rooms[0].id);
    if (!batchId && state.batches.length > 0) setBatchId(state.batches[0].id);
  }, [state.teachers, state.rooms, state.batches]);

  const addCourse = () => {
    const trimmedCode = code.trim();
    if (!trimmedCode) {
      alert('Please enter a course code.');
      return;
    }
    if (!teacherId || !roomId || !batchId) {
      alert('Please make sure a teacher, room, and level-term are selected.');
      return;
    }

    const newCourse: Course = {
      id: `crs-${Date.now()}`,
      code: trimmedCode,
      title: title.trim() || trimmedCode,
      teacherId,
      roomId,
      batchId,
      type,
      sessionsPerWeek,
      durationSlots,
    };

    setState((prev) => ({ ...prev, courses: [...prev.courses, newCourse] }));
    setCode('');
    setTitle('');
  };

  const removeCourse = (id: string) => {
    // Drop the course's scheduled and unscheduled sessions too, so no routine row is
    // left pointing at a course that no longer exists (same as the assistant's deleteCourse).
    setState((prev) => ({
      ...prev,
      courses: prev.courses.filter((c) => c.id !== id),
      routine: prev.routine.filter((entry) => entry.courseId !== id),
      unscheduled: prev.unscheduled.filter((item) => item.course.id !== id),
    }));
  };

  const courseTypeStyles: Record<CourseType, { bg: string; text: string; label: string }> = {
    theory: { bg: 'bg-emerald-100 border-emerald-200', text: 'text-emerald-800', label: 'Theory' },
    lab: { bg: 'bg-teal-100 border-teal-200', text: 'text-teal-800', label: 'Lab / Practical' },
    tutorial: { bg: 'bg-purple-100 border-purple-200', text: 'text-purple-800', label: 'Tutorial' },
    project: { bg: 'bg-amber-100 border-amber-200', text: 'text-amber-800', label: 'Project / Thesis' },
    other: { bg: 'bg-slate-100 border-slate-200', text: 'text-slate-800', label: 'Other' },
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-serif text-2xl font-bold text-slate-900">Courses & Class Assignments</h2>
        <p className="text-sm text-slate-600 mt-1 max-w-3xl">
          Connect courses to assigned faculty, room, student cohort, class frequency (sessions/week), and period duration (e.g., 2 consecutive slots for a lab).
        </p>
      </div>

      {/* Add Course Form Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
          <BookOpen className="w-5 h-5 text-amber-600" />
          <h3 className="font-serif font-bold text-slate-900">Add Course Assignment</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Course Code *
            </label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. ICE 3143"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50 bg-slate-50"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Course Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Digital Signal Processing"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50 bg-slate-50"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Assigned Teacher
            </label>
            <select
              value={teacherId}
              onChange={(e) => setTeacherId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50 bg-slate-50"
            >
              {state.teachers.length === 0 ? (
                <option value="">-- Add a teacher first --</option>
              ) : (
                state.teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.initial})
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Assigned Room
            </label>
            <select
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50 bg-slate-50"
            >
              {state.rooms.length === 0 ? (
                <option value="">-- Add a room first --</option>
              ) : (
                state.rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Level-Term / Cohort
            </label>
            <select
              value={batchId}
              onChange={(e) => setBatchId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50 bg-slate-50"
            >
              {state.batches.length === 0 ? (
                <option value="">-- Add a cohort first --</option>
              ) : (
                state.batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Course Type
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as CourseType)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50 bg-slate-50"
            >
              <option value="theory">Theory</option>
              <option value="lab">Lab / Practical</option>
              <option value="tutorial">Tutorial</option>
              <option value="project">Project / Thesis</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Sessions / Week
            </label>
            <input
              type="number"
              min="1"
              max="5"
              value={sessionsPerWeek}
              onChange={(e) => setSessionsPerWeek(parseInt(e.target.value) || 1)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50 bg-slate-50"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Duration (Slots)
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                min="1"
                max="3"
                value={durationSlots}
                onChange={(e) => setDurationSlots(parseInt(e.target.value) || 1)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50 bg-slate-50"
              />
              <button
                onClick={addCourse}
                className="flex items-center gap-1 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-medium rounded-lg text-sm transition-colors shadow-sm shrink-0"
              >
                <Plus className="w-4 h-4" /> Add
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Courses Catalog Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-100 text-slate-600 font-medium text-xs uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="p-3">Course</th>
                <th className="p-3">Teacher</th>
                <th className="p-3">Room</th>
                <th className="p-3">Level-Term</th>
                <th className="p-3">Type</th>
                <th className="p-3 text-center">Frequency</th>
                <th className="p-3 text-center">Duration</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {state.courses.map((course) => {
                const teacher = state.teachers.find((t) => t.id === course.teacherId);
                const room = state.rooms.find((r) => r.id === course.roomId);
                const batch = state.batches.find((b) => b.id === course.batchId);
                const style = courseTypeStyles[course.type] || courseTypeStyles.other;

                return (
                  <tr key={course.id} className="hover:bg-slate-50">
                    <td className="p-3">
                      <div className="font-bold text-slate-900">{course.code}</div>
                      {course.title && course.title !== course.code && (
                        <div className="text-xs text-slate-500 truncate max-w-xs">{course.title}</div>
                      )}
                    </td>
                    <td className="p-3 text-slate-700 font-medium">
                      <span className="flex items-center gap-1">
                        <User className="w-3.5 h-3.5 text-slate-400" />
                        {teacher ? teacher.name : <span className="text-red-500 italic">Unassigned</span>}
                      </span>
                    </td>
                    <td className="p-3 text-slate-600">
                      <span className="flex items-center gap-1">
                        <DoorOpen className="w-3.5 h-3.5 text-slate-400" />
                        {room ? room.name : <span className="text-red-500 italic">Unassigned</span>}
                      </span>
                    </td>
                    <td className="p-3 text-slate-600">
                      <span className="flex items-center gap-1">
                        <GraduationCap className="w-3.5 h-3.5 text-slate-400" />
                        {batch ? batch.name : <span className="text-red-500 italic">Unassigned</span>}
                      </span>
                    </td>
                    <td className="p-3">
                      <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${style.bg} ${style.text}`}>
                        {style.label}
                      </span>
                    </td>
                    <td className="p-3 text-center font-semibold text-slate-700">
                      {course.sessionsPerWeek}x / wk
                    </td>
                    <td className="p-3 text-center">
                      <span className="inline-flex items-center gap-1 text-xs text-slate-600 bg-slate-100 px-2 py-0.5 rounded font-mono">
                        <Clock className="w-3 h-3 text-slate-400" />
                        {course.durationSlots} slot{course.durationSlots > 1 ? 's' : ''}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      <button
                        onClick={() => removeCourse(course.id)}
                        className="text-slate-400 hover:text-red-600 p-1.5 rounded hover:bg-red-50 transition-colors"
                        title="Delete course"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}

              {state.courses.length === 0 && (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-sm text-slate-400 italic">
                    No courses added yet. Please add courses to generate the timetable.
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
