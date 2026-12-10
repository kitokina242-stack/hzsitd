'use client';

import React, { useState } from 'react';
import {
  FileText,
  Plus,
  Search,
  ArrowLeft,
  Clock,
  X,
  Building2,
  Eye,
  Upload,
  Pencil,
  Trash2,
  ExternalLink,
  AlertCircle,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import {
  useGetTemplatesQuery,
  useCreateTemplateMutation,
  useUpdateTemplateMutation,
  useDeleteTemplateMutation,
  useUploadTemplateFileMutation,
  LetterTemplate,
} from '@/modules/lettermodule/services/securityAssetsApi';
import { useGetDirectoriesQuery } from '@/modules/authmodule/services/authApi';
import { getApiError } from '@/modules/lettermodule/services/letters.api';
import { resolveTemplateUrl, DEFAULT_TEMPLATE, renderTemplate } from '@/modules/lettermodule/utils/letterTemplate';
import LetterPreviewModal from '@/modules/lettermodule/components/LetterPreviewModal';
import { useToast } from '@/components/ToastProvider';
import { validateDocumentFile, validateTextRange } from '@/utils/validation';

const TEMPLATE_EXTENSIONS = ['.html', '.htm', '.doc', '.docx', '.pdf'];
const TEMPLATE_MIME_TYPES = [
  'text/html',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/pdf',
];

interface TemplatesManagerProps {
  onBackToDashboard: () => void;
}

const getFileNameFromKey = (key?: string | null) =>
  key ? key.split('/').pop()?.split('?')[0] || key : null;

export const TemplatesManager: React.FC<TemplatesManagerProps> = ({ onBackToDashboard }) => {
  const toast = useToast();
  const { data: remoteData, isLoading, isError, error, refetch } = useGetTemplatesQuery();
  const [createTemplateApi, { isLoading: isCreating }] = useCreateTemplateMutation();
  const [updateTemplateApi, { isLoading: isUpdating }] = useUpdateTemplateMutation();
  const [deleteTemplateApi, { isLoading: isDeleting }] = useDeleteTemplateMutation();
  const [uploadFileApi, { isLoading: isUploading }] = useUploadTemplateFileMutation();
  const { data: dirsData } = useGetDirectoriesQuery();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [confirmDeactivateTpl, setConfirmDeactivateTpl] = useState<LetterTemplate | null>(null);

  // Form Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTpl, setEditingTpl] = useState<LetterTemplate | null>(null);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [directoryId, setDirectoryId] = useState<number | ''>('');
  const [isActive, setIsActive] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [savedId, setSavedId] = useState<number | null>(null);
  const [modalError, setModalError] = useState('');
  const [nameError, setNameError] = useState('');
  const [fileError, setFileError] = useState('');
  const [actionError, setActionError] = useState('');

  // Preview Modal
  const [previewTemplate, setPreviewTemplate] = useState<LetterTemplate | null>(null);

  const directories = dirsData?.directories || [];
  const templatesList: LetterTemplate[] = remoteData?.data || [];

  const getDirName = (dirId: number | null | undefined, fallback?: string) => {
    if (dirId == null) return 'Global (All Directorates)';
    const match = directories.find((d) => Number(d.id ?? d.directory_id) === Number(dirId));
    return match?.name || fallback || `Directory #${dirId}`;
  };

  const filtered = templatesList.filter((t) => {
    if (statusFilter === 'active' && !t.is_active) return false;
    if (statusFilter === 'inactive' && t.is_active) return false;
    const q = searchQuery.toLowerCase();
    return (
      t.template_name.toLowerCase().includes(q) ||
      (t.description || '').toLowerCase().includes(q) ||
      getDirName(t.directory_id, t.directory_name).toLowerCase().includes(q)
    );
  });

  const openCreateModal = () => {
    setEditingTpl(null);
    setName('');
    setDesc('');
    setDirectoryId('');
    setIsActive(true);
    setFile(null);
    setSavedId(null);
    setModalError('');
    setNameError('');
    setFileError('');
    setIsModalOpen(true);
  };

  const openEditModal = (tpl: LetterTemplate) => {
    setEditingTpl(tpl);
    setName(tpl.template_name);
    setDesc(tpl.description || '');
    setDirectoryId(tpl.directory_id ?? '');
    setIsActive(tpl.is_active);
    setFile(null);
    setSavedId(null);
    setModalError('');
    setNameError('');
    setFileError('');
    setIsModalOpen(true);
  };

  const handleTemplateFileChange = (nextFile: File | null) => {
    setModalError('');
    const err = validateDocumentFile(nextFile, {
      required: false,
      allowedExtensions: TEMPLATE_EXTENSIONS,
      allowedMimeTypes: TEMPLATE_MIME_TYPES,
      maxMb: 10,
      label: 'template file',
    });
    if (err) {
      setFileError(err);
      setFile(null);
      return;
    }
    setFileError('');
    setFile(nextFile);
  };

  const isCreateMode = !editingTpl && savedId === null;
  const requiresFile = isCreateMode || (Boolean(editingTpl) && !editingTpl?.template_storage_key);
  const nameTrimmed = name.trim();
  const isFormComplete =
    nameTrimmed.length >= 2 &&
    nameTrimmed.length <= 255 &&
    !fileError &&
    (!requiresFile || Boolean(file));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');

    const titleErr = validateTextRange(name, {
      label: 'Template title',
      required: true,
      min: 2,
      max: 255,
    });
    const docErr = validateDocumentFile(file, {
      required: requiresFile,
      allowedExtensions: TEMPLATE_EXTENSIONS,
      allowedMimeTypes: TEMPLATE_MIME_TYPES,
      maxMb: 10,
      label: 'template file (.html, .htm, .doc, .docx, or .pdf)',
    });
    const descErr = validateTextRange(desc, {
      label: 'Description',
      required: false,
      min: 0,
      max: 1000,
    });

    setNameError(titleErr || '');
    setFileError(docErr || '');

    if (titleErr || docErr || descErr) {
      setModalError(titleErr || docErr || descErr || 'Please fix the highlighted fields.');
      return;
    }

    let tplId = savedId ?? editingTpl?.template_id ?? null;

    try {
      if (tplId === null) {
        const res = await createTemplateApi({
          template_name: name.trim(),
          description: desc.trim() || null,
          directory_id: directoryId === '' ? null : Number(directoryId),
          is_active: isActive,
        }).unwrap();
        tplId = res.data.template_id;
        setSavedId(tplId);
      } else if (editingTpl && savedId === null) {
        await updateTemplateApi({
          template_id: editingTpl.template_id,
          body: {
            template_name: name.trim(),
            description: desc.trim() || null,
            directory_id: directoryId === '' ? null : Number(directoryId),
            is_active: isActive,
          },
        }).unwrap();
      }

      if (file && tplId !== null) {
        await uploadFileApi({ template_id: tplId, file }).unwrap();
      }
      await refetch();
      toast.success(editingTpl ? 'Template updated successfully.' : 'Template created successfully.');
      setIsModalOpen(false);
    } catch (err) {
      const msg = getApiError(err).message;
      if (tplId !== null && !editingTpl && file) {
        setModalError(`Template saved, but file upload failed: ${msg}. Try uploading the file again.`);
        toast.error(`Template saved, but file upload failed: ${msg}`);
      } else {
        setModalError(msg);
        toast.error(msg || 'Could not save template.');
      }
    }
  };

  const handleConfirmDeactivate = async () => {
    if (!confirmDeactivateTpl) return;
    setActionError('');
    try {
      await deleteTemplateApi(confirmDeactivateTpl.template_id).unwrap();
      await refetch();
      toast.success(`Template "${confirmDeactivateTpl.template_name}" deactivated.`);
      setConfirmDeactivateTpl(null);
    } catch (err) {
      const msg = getApiError(err).message;
      setActionError(msg);
      toast.error(msg || 'Could not deactivate template.');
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
            <FileText className="w-7 h-7 text-blue-600" />
            <span>Official Letterhead &amp; Document Templates</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage HTML letterhead layouts and reusable correspondence templates stored on the backend.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-blue-50 text-blue-800 border border-blue-200">
            {templatesList.filter((t) => t.is_active).length} Active Templates
          </span>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 transition shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Document Template</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search templates by title or description..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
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
                  ? 'bg-blue-700 text-white'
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
            <span>Could not load templates from backend: {getApiError(error).message}</span>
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
              <div className="w-12 h-12 rounded-xl bg-slate-200" />
              <div className="h-4 w-2/3 bg-slate-200 rounded" />
              <div className="h-3 w-full bg-slate-100 rounded" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 space-y-2">
          <FileText className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">No templates found</p>
          <p className="text-xs text-slate-500">
            Create a template and upload an HTML layout file to use it in letter previews.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((tpl) => {
            const fileName = getFileNameFromKey(tpl.template_storage_key);
            const fileUrl = tpl.template_storage_key ? resolveTemplateUrl(tpl.template_storage_key) : null;
            return (
              <div
                key={tpl.template_id}
                className="p-5 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between hover:border-blue-300 transition"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700 flex-shrink-0">
                      <FileText className="w-6 h-6" />
                    </div>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                        tpl.is_active
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {tpl.is_active ? 'Active Template' : 'Inactive'}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-slate-900 leading-snug">
                      {tpl.template_name}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                      {tpl.description || 'No description provided'}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-2 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-slate-400" />
                      <span>{getDirName(tpl.directory_id, tpl.directory_name)}</span>
                    </p>
                    <div className="mt-2 text-[10px] font-mono text-slate-500 truncate">
                      {fileName ? `File: ${fileName}` : 'No HTML/DOCX file uploaded yet'}
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>ID: #{tpl.template_id}</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    {fileUrl && (
                      <>
                        <button
                          type="button"
                          onClick={() => setPreviewTemplate(tpl)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-semibold hover:bg-blue-100 transition cursor-pointer"
                          title="Preview HTML layout"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Preview</span>
                        </button>
                        <a
                          href={fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition"
                          title="Open raw file"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditModal(tpl)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 transition cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                    {tpl.is_active && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeactivateTpl(tpl)}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                        title="Deactivate template"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Template Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-5 h-5 text-blue-600" />
                <span>{editingTpl ? 'Edit Document Template' : 'Create Document Template'}</span>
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
                  Template Title *
                </label>
                <input
                  type="text"
                  required
                  maxLength={255}
                  placeholder="e.g. Official Amharic Letter Template"
                  value={name}
                  disabled={savedId !== null}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (nameError) setNameError('');
                    if (modalError) setModalError('');
                  }}
                  className={`w-full px-3 py-2 text-xs bg-slate-50 border rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none ${
                    nameError ? 'border-rose-400' : 'border-slate-200'
                  }`}
                />
                {nameError && (
                  <p className="mt-1 text-[11px] font-medium text-rose-600">{nameError}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  placeholder="Specify when this template should be used..."
                  value={desc}
                  disabled={savedId !== null}
                  onChange={(e) => setDesc(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Directorate Scope
                </label>
                <select
                  value={directoryId}
                  disabled={savedId !== null}
                  onChange={(e) => setDirectoryId(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                >
                  <option value="">Global (All Directorates)</option>
                  {directories.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Template File (.html, .htm, .docx, .pdf) {requiresFile ? '*' : '(Optional)'}
                </label>
                <label
                  className={`flex items-center gap-3 p-3 rounded-xl border-2 border-dashed bg-slate-50 hover:border-blue-500 cursor-pointer transition ${
                    fileError ? 'border-rose-400' : 'border-slate-200'
                  }`}
                >
                  <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0 text-blue-600">
                    <Upload className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1 text-xs">
                    <div className="font-semibold text-slate-800 truncate">
                      {file
                        ? file.name
                        : getFileNameFromKey(editingTpl?.template_storage_key) || 'Choose HTML / DOCX template file'}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Max 10 MB · HTML templates support {'{{subject}}'}, {'{{{body}}}'}, {'{{signature_image}}'}, {'{{stamp_image}}'}
                    </div>
                  </div>
                  <input
                    type="file"
                    accept=".html,.htm,.doc,.docx,.pdf"
                    className="sr-only"
                    onChange={(e) => {
                      handleTemplateFileChange(e.target.files?.[0] ?? null);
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
                  disabled={savedId !== null}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>Active (available in Compose Letter modal)</span>
              </label>

              {!isFormComplete && !busy && (
                <p className="text-[11px] text-slate-500">
                  Enter a template title (at least 2 characters){requiresFile ? ' and upload a template file' : ''} to save.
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
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {busy
                      ? 'Saving…'
                      : savedId
                      ? 'Retry File Upload'
                      : editingTpl
                      ? 'Save Changes'
                      : 'Create Template'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Deactivate Confirmation Modal */}
      {confirmDeactivateTpl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Deactivate Template?</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Deactivate <strong>{confirmDeactivateTpl.template_name}</strong>? Existing letters remain unaffected, and it will be hidden from new letter drafts.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setConfirmDeactivateTpl(null)}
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
                <span>{isDeleting ? 'Deactivating…' : 'Deactivate Template'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Template Live HTML Preview Modal */}
      {previewTemplate && (
        <LetterPreviewModal
          open={!!previewTemplate}
          onClose={() => setPreviewTemplate(null)}
          templateKey={previewTemplate.template_storage_key ?? null}
          templateName={previewTemplate.template_name}
          data={{
            tracking_number: 'LTR-2026-000001',
            letter_date: '2026-12-04',
            letter_date_et: 'ህዳር 25 ቀን 2019 ዓ.ም',
            address: 'Hossana, Hadiya Zone',
            subject: 'Sample Subject Placeholder (ጉዳዩ)',
            body: renderTemplate('<p>This is a live preview of the selected HTML letterhead template.</p>', {}),
            owning_directory_name: 'Executive Office',
            received_directory_name: 'Software Development Directorate',
            received_by_name: 'Recipient Officer',
            received_username: 'Recipient Officer',
            sender_name: 'Department Head',
            sender_title: 'Head of Department',
            signature_image: '',
            stamp_image: '',
          }}
        />
      )}
    </div>
  );
};
