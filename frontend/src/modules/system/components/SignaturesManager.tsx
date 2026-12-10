'use client';

import React, { useState, useEffect } from 'react';
import {
  Key,
  Plus,
  Search,
  ArrowLeft,
  Clock,
  X,
  Shield,
  Upload,
  AlertCircle,
  RefreshCw,
  Power,
  Loader2,
} from 'lucide-react';
import {
  useGetSignaturesQuery,
  useCreateSignatureMutation,
  useUpdateSignatureMutation,
  useUploadSignatureImageMutation,
  Signature,
} from '@/modules/lettermodule/services/securityAssetsApi';
import { getApiError } from '@/modules/lettermodule/services/letters.api';
import { useAppSelector } from '@/store';
import { hasPermission } from '@/modules/authmodule/utils/permissions';
import { useToast } from '@/components/ToastProvider';
import { validateImageUpload, validateTextRange } from '@/utils/validation';

interface SignaturesManagerProps {
  onBackToDashboard: () => void;
  openCreateSignal?: number;
}

const SIGNATURE_TYPE_LABELS: Record<string, string> = {
  digital_certificate: 'PKI Digital Certificate',
  handwritten_image: 'Handwritten Signature Image',
  typed: 'Typed Signature',
};

export const SignaturesManager: React.FC<SignaturesManagerProps> = ({
  onBackToDashboard,
  openCreateSignal = 0,
}) => {
  const currentUser = useAppSelector((state) => state.auth.user);
  const activeRole = useAppSelector((state) => state.auth.activeRole);
  const toast = useToast();
  const canCreate = hasPermission(currentUser, activeRole, 'signature.create');
  const canUpdate = hasPermission(currentUser, activeRole, 'signature.update');

  const { data: remoteData, isLoading, isError, error, refetch } = useGetSignaturesQuery();
  const [createSignatureApi, { isLoading: isCreating }] = useCreateSignatureMutation();
  const [updateSignatureApi] = useUpdateSignatureMutation();
  const [uploadImageApi, { isLoading: isUploading }] = useUploadSignatureImageMutation();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [togglingId, setTogglingId] = useState<number | null>(null);

  // Create / Upload modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [uploadingFor, setUploadingFor] = useState<Signature | null>(null);
  const [sigType, setSigType] = useState<'handwritten_image' | 'digital_certificate' | 'typed'>('handwritten_image');
  const [reference, setReference] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<number | null>(null);
  const [modalError, setModalError] = useState('');
  const [referenceError, setReferenceError] = useState('');
  const [fileError, setFileError] = useState('');
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const sigsList: Signature[] = remoteData?.data || [];

  const filtered = sigsList.filter((s) => {
    if (statusFilter === 'active' && !s.is_active) return false;
    if (statusFilter === 'inactive' && s.is_active) return false;
    const q = searchQuery.toLowerCase();
    return (
      (s.signature_reference || '').toLowerCase().includes(q) ||
      (s.signer_name || '').toLowerCase().includes(q) ||
      (s.signature_type || '').toLowerCase().includes(q)
    );
  });

  const openCreateModal = () => {
    setUploadingFor(null);
    setSigType('handwritten_image');
    setReference('');
    setImageFile(null);
    setPreviewUrl(null);
    setCreatedId(null);
    setModalError('');
    setReferenceError('');
    setFileError('');
    setIsModalOpen(true);
  };

  useEffect(() => {
    if (openCreateSignal > 0 && canCreate) {
      openCreateModal();
    }
  }, [openCreateSignal, canCreate]);

  const openUploadModal = (sig: Signature) => {
    setUploadingFor(sig);
    setImageFile(null);
    setPreviewUrl(sig.signature_image_url || null);
    setCreatedId(sig.signature_id);
    setModalError('');
    setReferenceError('');
    setFileError('');
    setIsModalOpen(true);
  };

  const handleFileChange = (file: File | null) => {
    setModalError('');
    const err = validateImageUpload(file, {
      required: false,
      maxMb: 5,
      label: 'signature image',
    });
    if (err) {
      setFileError(err);
      setImageFile(null);
      setPreviewUrl(uploadingFor?.signature_image_url || null);
      return;
    }
    setFileError('');
    setImageFile(file);
    if (file) setPreviewUrl(URL.createObjectURL(file));
    else setPreviewUrl(uploadingFor?.signature_image_url || null);
  };

  const imageRequired = Boolean(uploadingFor) || sigType === 'handwritten_image';
  const refTrimmed = reference.trim();
  const isFormComplete = uploadingFor
    ? Boolean(imageFile) && !fileError
    : refTrimmed.length >= 2 &&
      refTrimmed.length <= 500 &&
      (!imageRequired || Boolean(imageFile)) &&
      !fileError;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');

    if (uploadingFor) {
      const imgErr = validateImageUpload(imageFile, {
        required: true,
        maxMb: 5,
        label: 'signature image',
      });
      setFileError(imgErr || '');
      if (imgErr || !imageFile) {
        setModalError(imgErr || 'Please choose a valid signature image file.');
        return;
      }
      try {
        await uploadImageApi({ signature_id: uploadingFor.signature_id, file: imageFile }).unwrap();
        await refetch();
        toast.success('Signature image uploaded successfully.');
        setIsModalOpen(false);
      } catch (err) {
        const msg = getApiError(err).message;
        setModalError(msg);
        toast.error(msg || 'Failed to upload signature image.');
      }
      return;
    }

    const refErr = validateTextRange(reference, {
      label: 'Signature Reference / Label',
      required: true,
      min: 2,
      max: 500,
    });
    const imgErr = validateImageUpload(imageFile, {
      required: sigType === 'handwritten_image',
      maxMb: 5,
      label: 'signature image',
    });

    setReferenceError(refErr || '');
    setFileError(imgErr || '');

    if (refErr || imgErr) {
      setModalError(
        refErr || imgErr || 'Please complete all required fields before registering a signature.'
      );
      return;
    }

    let id = createdId;
    try {
      if (id === null) {
        const res = await createSignatureApi({
          signature_type: sigType,
          signature_reference: refTrimmed,
        }).unwrap();
        id = res.data.signature_id;
        setCreatedId(id);
      }

      if (imageFile && id !== null) {
        await uploadImageApi({ signature_id: id, file: imageFile }).unwrap();
      }
      await refetch();
      toast.success('Signature registered successfully.');
      setIsModalOpen(false);
    } catch (err) {
      const msg = getApiError(err).message;
      if (id !== null && imageFile) {
        setModalError(`Signature registered, but image upload failed: ${msg}. Try again.`);
        toast.error(`Signature created, but image upload failed: ${msg}`);
      } else {
        setModalError(msg);
        toast.error(msg || 'Could not register signature.');
      }
    }
  };

  const handleToggleActive = async (sig: Signature) => {
    setActionError('');
    setTogglingId(sig.signature_id);
    try {
      await updateSignatureApi({
        signature_id: sig.signature_id,
        is_active: !sig.is_active,
      }).unwrap();
      await refetch();
      toast.success(sig.is_active ? 'Signature disabled.' : 'Signature enabled.');
    } catch (err) {
      const msg = getApiError(err).message;
      setActionError(msg);
      toast.error(msg || 'Could not update signature status.');
    } finally {
      setTogglingId(null);
    }
  };

  const busy = isCreating || isUploading;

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
            <Key className="w-7 h-7 text-purple-600" />
            <span>Signatures &amp; Cryptographic Keys</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage authenticated officer signature strokes, certificates, and uploaded signature images.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-purple-50 text-purple-800 border border-purple-200">
            {sigsList.filter((s) => s.is_active).length} Active Signatures
          </span>
          {canCreate && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 transition shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Register Signature</span>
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
            placeholder="Search by reference code or type..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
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
                  ? 'bg-purple-700 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {actionError && (
        <div className="flex items-center gap-2 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {isError && (
        <div className="flex items-center justify-between p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Could not load signatures from backend: {getApiError(error).message}</span>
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
              <div className="h-16 w-full rounded-xl bg-slate-200" />
              <div className="h-4 w-2/3 bg-slate-200 rounded" />
              <div className="h-3 w-1/2 bg-slate-100 rounded" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 space-y-2">
          <Key className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">No signatures found</p>
          <p className="text-xs text-slate-500">
            Register your official signature to sign outgoing correspondence.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((sig) => (
            <div
              key={sig.signature_id}
              className="p-5 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between hover:border-purple-300 transition"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-purple-100 text-purple-800">
                    {SIGNATURE_TYPE_LABELS[sig.signature_type] || sig.signature_type}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                      sig.is_active
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {sig.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>

                {/* Real Signature Image Box */}
                <div className="h-24 w-full rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center p-2 overflow-hidden">
                  {sig.signature_image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={sig.signature_image_url}
                      alt={sig.signature_reference || `Signature #${sig.signature_id}`}
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <div className="flex items-center gap-1.5 text-xs text-slate-400">
                      <Key className="w-4 h-4" />
                      <span>No signature image uploaded</span>
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="text-sm font-bold text-slate-900 leading-snug font-mono truncate">
                    {sig.signature_reference || `Signature #${sig.signature_id}`}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {sig.signer_name || `Officer User #${sig.signed_by}`}
                  </p>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  <span>ID: #{sig.signature_id}</span>
                </span>
                <div className="flex items-center gap-1.5">
                  {(canUpdate || canCreate) && (
                    <button
                      type="button"
                      onClick={() => openUploadModal(sig)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 transition cursor-pointer"
                    >
                      <Upload className="w-3 h-3" />
                      <span>{sig.signature_image_url ? 'Replace Image' : 'Upload Image'}</span>
                    </button>
                  )}
                  {canUpdate && (
                    <button
                      type="button"
                      disabled={togglingId === sig.signature_id}
                      onClick={() => handleToggleActive(sig)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg font-semibold transition cursor-pointer disabled:opacity-60 ${
                        sig.is_active
                          ? 'text-amber-700 hover:bg-amber-50'
                          : 'text-emerald-700 hover:bg-emerald-50'
                      }`}
                      title={sig.is_active ? 'Deactivate' : 'Activate'}
                    >
                      {togglingId === sig.signature_id ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Power className="w-3 h-3" />
                      )}
                      <span>
                        {togglingId === sig.signature_id
                          ? 'Updating…'
                          : sig.is_active
                          ? 'Disable'
                          : 'Enable'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Register / Upload Signature Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Shield className="w-5 h-5 text-purple-600" />
                <span>
                  {uploadingFor
                    ? `Upload Image — #${uploadingFor.signature_id}`
                    : 'Register Digital Signature'}
                </span>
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

              {!uploadingFor && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Signature Type *
                    </label>
                    <select
                      value={sigType}
                      disabled={createdId !== null}
                      onChange={(e) => {
                        const nextType = e.target.value as 'handwritten_image' | 'digital_certificate' | 'typed';
                        setSigType(nextType);
                        setModalError('');
                        if (nextType !== 'handwritten_image' && !imageFile) {
                          setFileError('');
                        }
                      }}
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-purple-500 focus:outline-none"
                    >
                      <option value="handwritten_image">Handwritten Signature Image</option>
                      <option value="digital_certificate">PKI Digital Certificate</option>
                      <option value="typed">Typed Signature</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Signature Reference / Label *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={500}
                      placeholder={
                        sigType === 'digital_certificate'
                          ? 'e.g. PKI-CERT-2026-001'
                          : sigType === 'typed'
                          ? 'e.g. Hanna Kebede — Directorate Seal'
                          : 'e.g. Hanna Kebede Handwritten Signature'
                      }
                      value={reference}
                      disabled={createdId !== null}
                      onChange={(e) => {
                        setReference(e.target.value);
                        if (referenceError) setReferenceError('');
                        if (modalError) setModalError('');
                      }}
                      className={`w-full px-3 py-2 text-xs bg-slate-50 border rounded-xl focus:ring-2 focus:ring-purple-500 focus:outline-none ${
                        referenceError ? 'border-rose-400' : 'border-slate-200'
                      }`}
                    />
                    {referenceError ? (
                      <p className="mt-1 text-[11px] font-medium text-rose-600">{referenceError}</p>
                    ) : (
                      <p className="mt-1 text-[11px] text-slate-400">
                        Required identifier shown when selecting your signature on letters (2–500 characters).
                      </p>
                    )}
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Signature Image (PNG / JPEG / WebP) {imageRequired ? '*' : '(Optional)'}
                </label>
                <label
                  className={`flex items-center gap-3 p-3 rounded-xl border-2 border-dashed bg-slate-50 hover:border-purple-500 cursor-pointer transition ${
                    fileError ? 'border-rose-400' : 'border-slate-200'
                  }`}
                >
                  <div className="w-20 h-14 rounded-lg bg-white border border-slate-200 flex items-center justify-center overflow-hidden shrink-0 p-1">
                    {previewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={previewUrl} alt="Signature preview" className="w-full h-full object-contain" />
                    ) : (
                      <Upload className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 text-xs">
                    <div className="font-semibold text-slate-800 truncate">
                      {imageFile ? imageFile.name : 'Choose signature image file'}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Transparent PNG recommended · Max 5 MB
                      {imageRequired ? ' · Required' : ''}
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

              {!isFormComplete && !busy && (
                <p className="text-[11px] text-slate-500">
                  {uploadingFor
                    ? 'Select a valid image file to upload.'
                    : sigType === 'handwritten_image'
                    ? 'Provide a reference label and upload a signature image to enable registration.'
                    : 'Enter a reference label (at least 2 characters) to enable registration.'}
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
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-xl transition shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {busy
                      ? 'Saving…'
                      : uploadingFor
                      ? 'Upload Signature Image'
                      : createdId
                      ? 'Retry Image Upload'
                      : 'Register Signature'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
