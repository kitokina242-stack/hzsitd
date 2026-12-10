'use client';

import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Plus,
  Search,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  X,
  Upload,
  Pencil,
  Trash2,
  AlertCircle,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import {
  useGetStampsQuery,
  useCreateStampMutation,
  useUpdateStampMutation,
  useDeleteStampMutation,
  useUploadStampImageMutation,
  Stamp,
} from '@/modules/lettermodule/services/securityAssetsApi';
import { useGetDirectoriesQuery } from '@/modules/authmodule/services/authApi';
import { getApiError } from '@/modules/lettermodule/services/letters.api';
import { useAppSelector } from '@/store';
import { hasPermission } from '@/modules/authmodule/utils/permissions';
import { useToast } from '@/components/ToastProvider';
import { validateImageUpload, validateTextRange } from '@/utils/validation';

interface StampsManagerProps {
  onBackToDashboard: () => void;
  openCreateSignal?: number;
}

const PLACEHOLDER_IMAGE_URL = 'https://pending-upload.invalid/stamp';

export const StampsManager: React.FC<StampsManagerProps> = ({
  onBackToDashboard,
  openCreateSignal = 0,
}) => {
  const currentUser = useAppSelector((state) => state.auth.user);
  const activeRole = useAppSelector((state) => state.auth.activeRole);
  const toast = useToast();
  const canCreate = hasPermission(currentUser, activeRole, 'stamp.create');
  const canUpdate = hasPermission(currentUser, activeRole, 'stamp.update');
  const canDelete = hasPermission(currentUser, activeRole, 'stamp.delete');

  const { data: remoteData, isLoading, isError, error, refetch } = useGetStampsQuery();
  const [createStampApi, { isLoading: isCreating }] = useCreateStampMutation();
  const [updateStampApi, { isLoading: isUpdating }] = useUpdateStampMutation();
  const [deleteStampApi, { isLoading: isDeleting }] = useDeleteStampMutation();
  const [uploadStampImageApi, { isLoading: isUploading }] = useUploadStampImageMutation();
  const { data: dirsData } = useGetDirectoriesQuery();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [confirmDeactivateStamp, setConfirmDeactivateStamp] = useState<Stamp | null>(null);

  // Create / Edit modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStamp, setEditingStamp] = useState<Stamp | null>(null);
  const [name, setName] = useState('');
  const [directoryId, setDirectoryId] = useState<number | ''>('');
  const [isActive, setIsActive] = useState(true);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<number | null>(null);
  const [modalError, setModalError] = useState('');
  const [nameError, setNameError] = useState('');
  const [fileError, setFileError] = useState('');
  const [actionFeedback, setActionFeedback] = useState('');

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const directories = dirsData?.directories || [];
  const stampsList: Stamp[] = remoteData?.data || [];

  const getDirName = (dirId: number | null | undefined, fallback?: string) => {
    if (dirId == null) return 'Global Department Seal';
    const match = directories.find((d) => Number(d.id ?? d.directory_id) === Number(dirId));
    return match?.name || fallback || `Directory #${dirId}`;
  };

  const filtered = stampsList.filter((s) => {
    if (statusFilter === 'active' && !s.is_active) return false;
    if (statusFilter === 'inactive' && s.is_active) return false;
    const q = searchQuery.toLowerCase();
    const dName = getDirName(s.directory_id, s.directory_name).toLowerCase();
    return s.stamp_name.toLowerCase().includes(q) || dName.includes(q);
  });

  const openCreateModal = () => {
    setEditingStamp(null);
    setName('');
    setDirectoryId(currentUser?.directory_id ?? '');
    setIsActive(true);
    setImageFile(null);
    setPreviewUrl(null);
    setCreatedId(null);
    setModalError('');
    setNameError('');
    setFileError('');
    setIsModalOpen(true);
  };

  useEffect(() => {
    if (openCreateSignal > 0 && canCreate) {
      openCreateModal();
    }
  }, [openCreateSignal, canCreate]);

  const openEditModal = (stamp: Stamp) => {
    setEditingStamp(stamp);
    setName(stamp.stamp_name);
    setDirectoryId(stamp.directory_id ?? '');
    setIsActive(stamp.is_active);
    setImageFile(null);
    setPreviewUrl(stamp.stamp_image_url || null);
    setCreatedId(stamp.stamp_id);
    setModalError('');
    setNameError('');
    setFileError('');
    setIsModalOpen(true);
  };

  const handleFileChange = (file: File | null) => {
    setModalError('');
    const err = validateImageUpload(file, {
      required: false,
      maxMb: 5,
      label: 'stamp image',
    });
    if (err) {
      setFileError(err);
      setImageFile(null);
      setPreviewUrl(editingStamp?.stamp_image_url || null);
      return;
    }
    setFileError('');
    setImageFile(file);
    if (file) {
      setPreviewUrl(URL.createObjectURL(file));
    } else if (editingStamp?.stamp_image_url) {
      setPreviewUrl(editingStamp.stamp_image_url);
    } else {
      setPreviewUrl(null);
    }
  };

  const nameTrimmed = name.trim();
  const isFormComplete =
    nameTrimmed.length >= 2 &&
    nameTrimmed.length <= 150 &&
    !fileError &&
    (Boolean(editingStamp) || Boolean(imageFile));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');

    const nErr = validateTextRange(name, {
      label: 'Stamp name',
      required: true,
      min: 2,
      max: 150,
    });
    const imgErr = validateImageUpload(imageFile, {
      required: !editingStamp && createdId === null,
      maxMb: 5,
      label: 'stamp image',
    });
    setNameError(nErr || '');
    setFileError(imgErr || '');

    if (nErr || imgErr) {
      setModalError(nErr || imgErr || 'Please fix the highlighted fields.');
      return;
    }

    let targetId = editingStamp?.stamp_id ?? createdId;

    try {
      if (editingStamp) {
        await updateStampApi({
          stamp_id: editingStamp.stamp_id,
          body: {
            stamp_name: name.trim(),
            directory_id: directoryId === '' ? null : Number(directoryId),
            is_active: isActive,
          },
        }).unwrap();
      } else if (targetId === null) {
        const res = await createStampApi({
          stamp_name: name.trim(),
          stamp_image_url: PLACEHOLDER_IMAGE_URL,
          directory_id: directoryId === '' ? undefined : Number(directoryId),
          is_active: isActive,
        }).unwrap();
        targetId = res.data.stamp_id;
        setCreatedId(targetId);
      }

      if (imageFile && targetId !== null) {
        await uploadStampImageApi({ stamp_id: targetId, file: imageFile }).unwrap();
      }

      await refetch();
      toast.success(editingStamp ? 'Stamp updated successfully.' : 'Official stamp registered.');
      setIsModalOpen(false);
    } catch (err) {
      const apiErr = getApiError(err);
      if (targetId !== null && !editingStamp && imageFile) {
        setModalError(
          `Stamp record created, but image upload failed: ${apiErr.message}. Select an image and retry.`
        );
        toast.error(`Stamp created, but image upload failed: ${apiErr.message}`);
      } else {
        setModalError(apiErr.message);
        toast.error(apiErr.message || 'Could not save stamp.');
      }
    }
  };

  const handleConfirmDeactivate = async () => {
    if (!confirmDeactivateStamp) return;
    setActionFeedback('');
    try {
      await deleteStampApi(confirmDeactivateStamp.stamp_id).unwrap();
      await refetch();
      toast.success(`Stamp "${confirmDeactivateStamp.stamp_name}" deactivated.`);
      setConfirmDeactivateStamp(null);
    } catch (err) {
      const msg = getApiError(err).message;
      setActionFeedback(msg);
      toast.error(msg || 'Failed to deactivate stamp.');
    }
  };

  const busy = isCreating || isUpdating || isUploading;

  return (
    <div className="space-y-6 animate-fade-in font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 bg-white border border-slate-200 rounded-2xl shadow-sm">
        <div>
          <button
            type="button"
            onClick={onBackToDashboard}
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 font-semibold mb-2 transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Dashboard Overview</span>
          </button>
          <h1 className="font-serif-executive text-2xl sm:text-3xl text-slate-900 flex items-center gap-2.5">
            <ShieldCheck className="w-7 h-7 text-emerald-600" />
            <span>Official Stamps &amp; Departmental Seals</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage live server-hosted zonal stamps, directorate seals, and emblem images.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200">
            {stampsList.filter((s) => s.is_active).length} Active Seals
          </span>
          {canCreate && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Register New Stamp</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search stamps by name or directorate..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div className="flex items-center gap-2">
          {(['all', 'active', 'inactive'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize transition cursor-pointer ${
                statusFilter === status
                  ? 'bg-emerald-700 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {actionFeedback && (
        <div className="flex items-center gap-2 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{actionFeedback}</span>
        </div>
      )}

      {isError && (
        <div className="flex items-center justify-between p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Could not load stamps from backend: {getApiError(error).message}</span>
          </div>
          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-rose-700 font-bold hover:bg-rose-100 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-52 rounded-2xl bg-white border border-slate-200 p-5 animate-pulse space-y-3">
              <div className="w-16 h-16 rounded-xl bg-slate-200" />
              <div className="h-4 w-2/3 bg-slate-200 rounded" />
              <div className="h-3 w-1/2 bg-slate-100 rounded" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 space-y-2">
          <ShieldCheck className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">No stamps found</p>
          <p className="text-xs text-slate-500">
            {stampsList.length === 0
              ? 'Register your first departmental stamp image to use on official letters.'
              : 'No stamps match your current search or filter.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((stamp) => (
            <div
              key={stamp.stamp_id}
              className="p-5 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between hover:border-emerald-300 transition"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="w-20 h-20 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center overflow-hidden p-1.5 flex-shrink-0">
                    {stamp.stamp_image_url && !stamp.stamp_image_url.includes('pending-upload.invalid') ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={stamp.stamp_image_url}
                        alt={stamp.stamp_name}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <ShieldCheck className="w-8 h-8 text-emerald-600" />
                    )}
                  </div>
                  <span
                    className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                      stamp.is_active
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {stamp.is_active ? 'Active Seal' : 'Inactive'}
                  </span>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-slate-900 leading-snug">
                    {stamp.stamp_name}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-slate-400" />
                    <span>{getDirName(stamp.directory_id, stamp.directory_name)}</span>
                  </p>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  <span>ID: #{stamp.stamp_id}</span>
                </span>
                <div className="flex items-center gap-1.5">
                  {canUpdate && (
                    <button
                      type="button"
                      onClick={() => openEditModal(stamp)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 transition cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Edit / Image</span>
                    </button>
                  )}
                  {canDelete && stamp.is_active && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeactivateStamp(stamp)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50 font-semibold transition cursor-pointer"
                      title="Deactivate stamp"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Stamp Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <span>{editingStamp ? 'Edit Stamp & Seal Image' : 'Register Official Stamp / Seal'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} noValidate className="mt-4 space-y-4">
              {modalError && (
                <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{modalError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Stamp Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={150}
                  placeholder="e.g. Official Directorate Seal"
                  value={name}
                  disabled={!editingStamp && createdId !== null}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (nameError) setNameError('');
                    if (modalError) setModalError('');
                  }}
                  className={`w-full px-3 py-2 text-xs bg-slate-50 border rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none ${
                    nameError ? 'border-rose-400' : 'border-slate-200'
                  }`}
                />
                {nameError && (
                  <p className="mt-1 text-[11px] font-medium text-rose-600">{nameError}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Directorate Scope
                </label>
                {activeRole === 'System Admin' ? (
                  <select
                    value={directoryId}
                    disabled={!editingStamp && createdId !== null}
                    onChange={(e) => setDirectoryId(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  >
                    <option value="">Default / Global</option>
                    {directories.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.code})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="w-full px-3 py-2 text-xs bg-slate-100 border border-slate-200 rounded-xl text-slate-700 font-semibold flex items-center justify-between">
                    <span>
                      {getDirName(
                        directoryId === '' ? currentUser?.directory_id : Number(directoryId),
                        currentUser?.directory_name
                      )}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-500">
                      {activeRole === 'Directory Lead' ? 'Director' : activeRole}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Stamp Image File (PNG / JPEG / WebP) {!editingStamp && '*'}
                </label>
                <label
                  className={`flex items-center gap-3 p-3 rounded-xl border-2 border-dashed bg-slate-50 hover:border-emerald-500 cursor-pointer transition ${
                    fileError ? 'border-rose-400' : 'border-slate-200'
                  }`}
                >
                  <div className="w-14 h-14 rounded-lg bg-white border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                    {previewUrl && !previewUrl.includes('pending-upload.invalid') ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={previewUrl} alt="Stamp preview" className="w-full h-full object-contain" />
                    ) : (
                      <Upload className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 text-xs">
                    <div className="font-semibold text-slate-800 truncate">
                      {imageFile ? imageFile.name : 'Choose stamp image from computer'}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Transparent PNG recommended · Max 5 MB
                    </div>
                  </div>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={(e) => {
                      handleFileChange(e.target.files?.[0] ?? null);
                      e.target.value = '';
                    }}
                  />
                </label>
                {fileError && (
                  <p className="mt-1 text-[11px] font-medium text-rose-600">{fileError}</p>
                )}
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>Active (available for selection on new letters)</span>
              </label>

              {!isFormComplete && !busy && (
                <p className="text-[11px] text-slate-500">
                  Enter a stamp name (at least 2 characters){!editingStamp ? ' and upload a stamp image' : ''} to save.
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy || !isFormComplete}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {busy
                      ? 'Saving…'
                      : createdId && !editingStamp
                      ? 'Retry Image Upload'
                      : editingStamp
                      ? 'Save Changes'
                      : 'Register Stamp'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Deactivate Confirmation Modal */}
      {confirmDeactivateStamp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Deactivate Official Stamp?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Deactivate <strong>{confirmDeactivateStamp.stamp_name}</strong>? Existing letters keep this stamp, but it will no longer appear when composing new letters.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setConfirmDeactivateStamp(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDeactivate}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition disabled:opacity-60 cursor-pointer"
              >
                {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isDeleting ? 'Deactivating…' : 'Deactivate Stamp'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
