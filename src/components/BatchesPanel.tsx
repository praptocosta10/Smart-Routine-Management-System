import React, { useState } from 'react';
import { Plus, Trash2, GraduationCap, Users, Building2 } from 'lucide-react';
import { ProjectState, Batch } from '../types';

interface Props {
  state: ProjectState;
  setState: React.Dispatch<React.SetStateAction<ProjectState>>;
}

export const BatchesPanel: React.FC<Props> = ({ state, setState }) => {
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('CSE');
  const [studentCount, setStudentCount] = useState<number>(60);

  const addBatch = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const newBatch: Batch = {
      id: `batch-${Date.now()}`,
      name: trimmed,
      department: department.trim() || 'General',
      studentCount,
    };
    setState((prev) => ({ ...prev, batches: [...prev.batches, newBatch] }));
    setName('');
  };

  const removeBatch = (id: string) => {
    const batch = state.batches.find((b) => b.id === id);
    const usedBy = state.courses.filter((course) => course.batchId === id);
    if (usedBy.length > 0) {
      // Deleting the cohort would leave those courses pointing at a cohort that no longer exists.
      alert(
        `Level-term ${batch?.name ?? ''} is still assigned to ${usedBy.length} course(s): ${usedBy
          .map((course) => course.code)
          .join(', ')}. Reassign or delete those courses first.`,
      );
      return;
    }
    setState((prev) => ({
      ...prev,
      batches: prev.batches.filter((b) => b.id !== id),
    }));
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-serif text-2xl font-bold text-slate-900">Student Cohorts & Level-Terms</h2>
        <p className="text-sm text-slate-600 mt-1 max-w-3xl">
          Define student groups or level-term batches (e.g., L1T1, L2T1, Grade 10). The generator ensures no student batch is assigned to two overlapping classes at the same time.
        </p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
          <GraduationCap className="w-5 h-5 text-amber-600" />
          <h3 className="font-serif font-bold text-slate-900">Add New Level-Term / Cohort</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Level-Term / Batch Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addBatch()}
              placeholder="e.g. Level-1 Term-I or Grade 10-A"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50 bg-slate-50"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Department / Tag
            </label>
            <input
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="e.g. CSE or Science"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50 bg-slate-50"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Est. Students
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                min="1"
                value={studentCount}
                onChange={(e) => setStudentCount(parseInt(e.target.value) || 1)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50 bg-slate-50"
              />
              <button
                onClick={addBatch}
                className="flex items-center gap-1 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-medium rounded-lg text-sm transition-colors shadow-sm shrink-0"
              >
                <Plus className="w-4 h-4" /> Add
              </button>
            </div>
          </div>
        </div>

        {/* Batches Table */}
        <div className="overflow-x-auto rounded-lg border border-slate-200 mt-4">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-100 text-slate-600 font-medium text-xs uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="p-3">Level-Term Name</th>
                <th className="p-3">Department</th>
                <th className="p-3">Student Strength</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {state.batches.map((batch) => (
                <tr key={batch.id} className="hover:bg-slate-50">
                  <td className="p-3 font-semibold text-slate-800">{batch.name}</td>
                  <td className="p-3 text-slate-600">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-slate-100 text-xs font-medium text-slate-700">
                      <Building2 className="w-3 h-3 text-slate-400" />
                      {batch.department || 'General'}
                    </span>
                  </td>
                  <td className="p-3 text-slate-600">
                    <span className="flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      {batch.studentCount || 'N/A'} students
                    </span>
                  </td>
                  <td className="p-3 text-right">
                    <button
                      onClick={() => removeBatch(batch.id)}
                      className="text-slate-400 hover:text-red-600 p-1.5 rounded hover:bg-red-50 transition-colors"
                      title="Delete cohort"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {state.batches.length === 0 && (
                <tr>
                  <td colSpan={4} className="p-6 text-center text-sm text-slate-400 italic">
                    No level-terms added yet. Please add at least one student cohort.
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
