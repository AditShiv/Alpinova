import React, { useState, useEffect } from 'react';
import {
  GraduationCap,
  Building,
  Globe,
  BookOpen,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  Sparkles,
} from 'lucide-react';
import { formatUserError } from '../lib/errorMessages';
import { AcademicProfileUpdate } from '../services/firestoreService';

export interface AcademicProfileModalProps {
  isOpen: boolean;
  currentBoard?: string;
  currentClass?: string;
  currentCountry?: string;
  currentSchool?: string;
  onClose: () => void;
  onSave: (updates: AcademicProfileUpdate) => Promise<void>;
  isMandatoryPrompt?: boolean;
}

const COMMON_BOARDS = [
  { id: 'CBSE', label: 'CBSE', desc: 'Central Board (NCERT Pattern)', available: true },
  { id: 'ICSE', label: 'ICSE / ISC', desc: 'CISCE Council Standard', available: false },
  { id: 'State Board', label: 'State Board', desc: 'Regional State Syllabus', available: false },
  { id: 'Cambridge / IGCSE', label: 'Cambridge / IGCSE', desc: 'UK International Standard', available: false },
  { id: 'IB', label: 'IB (MYP / DP)', desc: 'International Baccalaureate', available: false },
  { id: 'US Common Core / AP', label: 'US / Common Core', desc: 'American Standard & AP', available: false },
  { id: 'Other', label: 'Other', desc: 'Custom Curriculum', available: false },
];

const COMMON_CLASSES = [
  { id: 'Class 9', label: 'Class 9', available: false },
  { id: 'Class 10', label: 'Grade 10 (Class 10)', available: true },
  { id: 'Class 11', label: 'Class 11', available: false },
  { id: 'Class 12', label: 'Class 12', available: false },
  { id: 'Grade 6-8', label: 'Grade 6-8', available: false },
  { id: 'College / Degree', label: 'College / Degree', available: false },
];

const COMMON_COUNTRIES = [
  'India',
  'United States',
  'United Kingdom',
  'United Arab Emirates',
  'Canada',
  'Singapore',
  'Australia',
  'Other',
];

export const AcademicProfileModal: React.FC<AcademicProfileModalProps> = ({
  isOpen,
  currentBoard = '',
  currentClass = '',
  currentCountry = 'India',
  currentSchool = '',
  onClose,
  onSave,
  isMandatoryPrompt = false,
}) => {
  const [board, setBoard] = useState('CBSE');
  const [studentClass, setStudentClass] = useState('Class 10');
  const [country, setCountry] = useState(currentCountry || 'India');
  const [school, setSchool] = useState(currentSchool);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setBoard('CBSE');
      setStudentClass('Class 10');
      setCountry(currentCountry || 'India');
      setSchool(currentSchool || '');
      setError(null);
    }
  }, [isOpen, currentBoard, currentClass, currentCountry, currentSchool]);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const finalBoard = 'CBSE';
    const finalClass = 'Class 10';
    const finalCountry = country.trim();
    const finalSchool = school.trim();

    if (!finalBoard) {
      setError('Please select or specify your curriculum board (e.g. CBSE).');
      return;
    }
    if (!finalClass) {
      setError('Please select or enter your class or grade level.');
      return;
    }

    setError(null);
    setIsSaving(true);
    try {
      await onSave({
        studentBoard: finalBoard,
        studentClass: finalClass,
        studentCountry: finalCountry || 'India',
        studentSchool: finalSchool,
      });
      onClose();
    } catch (err: any) {
      setError(formatUserError(err, 'Failed to save academic profile.'));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div
      onClick={() => {
        if (!isSaving && !isMandatoryPrompt) onClose();
      }}
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] flex flex-col bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 sm:my-auto"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-800 p-4 sm:p-6 text-white relative shrink-0">
          <div className="flex items-center gap-3 pr-8 sm:pr-0">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-white/15 backdrop-blur-sm border border-white/20 flex items-center justify-center text-white shrink-0">
              <GraduationCap className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono font-bold tracking-wider uppercase bg-white/20 px-2 py-0.5 rounded-full">
                  Curriculum Personalization
                </span>
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold mt-1 text-white">
                Set Your Academic Board &amp; Class
              </h2>
              <p className="text-xs text-emerald-100 mt-0.5">
                Questions generated in Mountain Climb will strictly match your board examination style!
              </p>
            </div>
          </div>

          {!isMandatoryPrompt && (
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="absolute right-3 top-3 sm:right-4 sm:top-4 p-2 rounded-xl text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 text-xs sm:text-sm">
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
          {/* Board Selection */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
              <span>Curriculum Board</span>
              <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {COMMON_BOARDS.map((b) => {
                const isSelected = board === b.id && b.available;
                return (
                  <button
                    key={b.id}
                    type="button"
                    disabled={!b.available}
                    onClick={() => {
                      if (!b.available) return;
                      setBoard(b.id);
                    }}
                    className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-bold ring-2 ring-emerald-500/20 cursor-pointer'
                        : 'border-slate-200 bg-slate-50/60 text-slate-400 opacity-75 cursor-not-allowed'
                    }`}
                  >
                    <span className="font-semibold text-xs">{b.label}</span>
                    <span className={`text-[10px] font-normal mt-0.5 ${b.available ? 'text-emerald-700' : 'text-slate-400'}`}>
                      {b.available ? b.desc : 'Coming Soon'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Class / Grade Selection */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5 text-emerald-600" />
              <span>Class / Grade Level</span>
              <span className="text-rose-500">*</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {COMMON_CLASSES.map((cls) => {
                const isSelected = studentClass === cls.id && cls.available;
                return (
                  <button
                    key={cls.id}
                    type="button"
                    disabled={!cls.available}
                    onClick={() => {
                      if (!cls.available) return;
                      setStudentClass(cls.id);
                    }}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all inline-flex items-center gap-1.5 ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs cursor-pointer'
                        : 'border-slate-200 bg-slate-50/60 text-slate-400 opacity-75 cursor-not-allowed'
                    }`}
                  >
                    <span>{cls.label}</span>
                    {!cls.available && (
                      <span className="text-[10px] font-normal text-slate-400">· Coming Soon</span>
                    )}
                  </button>
                );
              })}
              <button
                type="button"
                disabled
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50/60 text-slate-400 opacity-75 text-xs font-semibold cursor-not-allowed inline-flex items-center gap-1.5"
              >
                <span>Other</span>
                <span className="text-[10px] font-normal text-slate-400">· Coming Soon</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Currently only Grade 10 (CBSE) is available. More grades and boards are coming soon.
            </p>
          </div>

          {/* Country & School Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-emerald-600" />
                <span>Country</span>
              </label>
              <select
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white cursor-pointer"
              >
                {COMMON_COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Building className="w-3.5 h-3.5 text-emerald-600" />
                <span>School Name <span className="font-normal text-slate-400 lowercase">(optional)</span></span>
              </label>
              <input
                type="text"
                maxLength={120}
                value={school}
                onChange={(e) => setSchool(e.target.value)}
                placeholder="e.g. Delhi Public School"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
              />
            </div>
          </div>

          {/* Help Banner */}
          <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/60 text-xs text-amber-900 flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong>Local AI alignment:</strong> Every on-the-spot question crafted by the in-app Mini-LLM &amp; Chapter AI in Mountain Climb adapts to your board’s syllabus depth, terminology, and marking style. You can update these details anytime in <strong>Settings</strong>!
            </p>
          </div>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          </div>

          {/* Action Buttons */}
          <div className="px-4 py-3 sm:px-6 sm:py-4 border-t border-slate-100 bg-white flex items-center justify-end gap-3 shrink-0">
            {!isMandatoryPrompt && (
              <button
                type="button"
                disabled={isSaving}
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-2 px-5 sm:px-6 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>{isSaving ? 'Saving...' : 'Save & Tailor Climb Questions'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
