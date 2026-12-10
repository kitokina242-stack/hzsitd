'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { Letter } from '@/types/letter';
import { Directory, User } from '@/types/auth';
import { useExecuteLetterActionMutation } from '../services/letterApi';
import { getApiError } from '../services/letters.api';
import { useToast } from '@/components/ToastProvider';
import { validateTextRange } from '@/utils/validation';
import { AlertCircle, X, Send, Share2, UserCheck, Loader2 } from 'lucide-react';

interface AssignMinuteModalProps {
  letter: Letter | null;
  isOpen: boolean;
  mode: 'assign_directory' | 'delegate_officer';
  directories: Directory[];
  officers: User[];
  onClose: () => void;
}

const AssignMinuteModalContent: React.FC<Omit<AssignMinuteModalProps, 'isOpen'> & { letter: Letter }> = ({
  letter,
  mode,
  directories,
  officers,
  onClose,
}) => {
  const [selectedDirectoryId, setSelectedDirectoryId] = useState<number | ''>('');
  const [selectedOfficerId, setSelectedOfficerId] = useState<number | ''>('');
  const [minuteText, setMinuteText] = useState('');
  const [formError, setFormError] = useState('');
  const [executeAction, { isLoading }] = useExecuteLetterActionMutation();
  const toast = useToast();

  const isTargetSelected =
    mode === 'assign_directory' ? Boolean(selectedDirectoryId) : Boolean(selectedOfficerId);
  const canSubmit = isTargetSelected && minuteText.trim().length >= 3;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (mode === 'assign_directory' && !selectedDirectoryId) {
      setFormError('Please select a target directorate.');
      return;
    }
    if (mode === 'delegate_officer' && !selectedOfficerId) {
      setFormError('Please select a responsible officer.');
      return;
    }
    const noteErr = validateTextRange(minuteText, {
      label: 'Official minute / instruction note',
      required: true,
      min: 3,
      max: 2000,
    });
    if (noteErr) {
      setFormError(noteErr);
      return;
    }

    try {
      if (mode === 'assign_directory') {
        await executeAction({
          id: letter.id,
          action: 'assign_to_directory',
          recipient_directory_id: Number(selectedDirectoryId),
          notes: minuteText.trim(),
        }).unwrap();
        toast.success('Letter assigned to department.');
      } else {
        await executeAction({
          id: letter.id,
          action: 'delegate_to_officer',
          assigned_officer_id: Number(selectedOfficerId),
          notes: minuteText.trim(),
        }).unwrap();
        toast.success('Letter assigned to officer.');
      }
      onClose();
      setMinuteText('');
    } catch (err) {
      const msg = getApiError(err).message || 'Could not assign letter.';
      setFormError(msg);
      toast.error(msg);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/25 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center shadow-xs">
              {mode === 'assign_directory' ? (
                <Share2 className="w-4 h-4 text-white" />
              ) : (
                <UserCheck className="w-4 h-4 text-white" />
              )}
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {mode === 'assign_directory'
                  ? 'Minute & Assign to Directorate'
                  : 'Delegate Directive to Officer'}
              </h3>
              <p className="text-[11px] text-slate-500 font-mono">{letter.reference_no}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4">
          {formError && (
            <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}
          {/* Document Subject Summary */}
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">
              Official Subject
            </span>
            <p className="font-semibold text-slate-900 line-clamp-2">{letter.subject}</p>
            <span className="text-[11px] text-slate-500">
              Sender: {letter.external_sender_org || letter.sender_name || 'Government Office'}
            </span>
          </div>

          {/* Target Selection */}
          {mode === 'assign_directory' ? (
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Target Directorate *
              </label>
              <select
                required
                value={selectedDirectoryId}
                onChange={(e) => setSelectedDirectoryId(Number(e.target.value))}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-slate-900 focus:outline-none"
              >
                <option value="" disabled>
                  Select Directorate
                </option>
                {directories.map((dir) => (
                  <option key={dir.id} value={dir.id}>
                    {dir.name} ({dir.code})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Assign to Officer *
              </label>
              <select
                required
                value={selectedOfficerId}
                onChange={(e) => setSelectedOfficerId(Number(e.target.value))}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-slate-900 focus:outline-none"
              >
                <option value="" disabled>
                  Select Responsible Officer
                </option>
                {officers.map((officer) => (
                  <option key={officer.id} value={officer.id}>
                    {officer.full_name} — {officer.position_title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Minute / Instruction Note */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Official Minute / Executive Instruction Note *
            </label>
            <textarea
              required
              rows={4}
              value={minuteText}
              onChange={(e) => setMinuteText(e.target.value)}
              placeholder={
                mode === 'assign_directory'
                  ? 'e.g. Eng. Yohannes, please assess feasibility and prepare formal recommendation by Friday...'
                  : 'e.g. Almaz, please conduct site survey and prepare draft technical response letter...'
              }
              className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-slate-900 focus:outline-none"
            />
            <p className="text-[10px] text-slate-400 mt-1">
              This note will be saved in the letter&apos;s activity history.
            </p>
          </div>

          {/* Footer Action */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={isLoading}
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading || !canSubmit}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition shadow-xs disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {isLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>{isLoading ? 'Assigning…' : mode === 'assign_directory' ? 'Assign Department' : 'Assign to Officer'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const AssignMinuteModal: React.FC<AssignMinuteModalProps> = ({
  letter,
  isOpen,
  mode,
  directories,
  officers,
  onClose,
}) => {
  if (!isOpen || !letter) return null;
  return (
    <AssignMinuteModalContent
      key={`${letter.id}-${mode}`}
      letter={letter}
      mode={mode}
      directories={directories}
      officers={officers}
      onClose={onClose}
    />
  );
};
