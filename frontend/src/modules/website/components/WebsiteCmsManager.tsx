'use client';

import React, { useState } from 'react';
import { Globe, Megaphone, HelpCircle, Inbox, Plus, ArrowLeft, Check, CheckCircle2, AlertCircle, Trash2, X, Archive, Send, Loader2 } from 'lucide-react';
import {
  Announcement,
  FaqItem,
  ContactInquiry,
  useGetAnnouncementsQuery,
  useCreateAnnouncementMutation,
  usePublishAnnouncementMutation,
  useArchiveAnnouncementMutation,
  useGetFaqsQuery,
  useCreateFaqMutation,
  useDeleteFaqMutation,
  useGetContactInquiriesQuery,
  useResolveContactInquiryMutation,
} from '../services/websiteCmsApi';
import { getApiError } from '@/modules/lettermodule/services/letters.api';
import { useToast } from '@/components/ToastProvider';
import { validateTextRange } from '@/utils/validation';

interface WebsiteCmsManagerProps {
  onBackToDashboard: () => void;
}

const DEFAULT_ANNOUNCEMENTS: Announcement[] = [
  {
    announcement_id: 1,
    title: 'Public Launch of Official Electronic Letter Management Portal',
    content: 'The Hadiya Zone Innovation and Technology Department has inaugurated the centralized digital correspondence portal across all zonal woredas and city administrations.',
    status: 'published',
    published_at: new Date(Date.now() - 86400000 * 2).toISOString(),
    created_at: new Date(Date.now() - 86400000 * 3).toISOString()
  },
  {
    announcement_id: 2,
    title: 'Public Service Notice: Scheduled Fiber Backbone Maintenance',
    content: 'Zonal core network upgrading will occur this weekend from 2:00 AM to 6:00 AM with minimal service interruption expected.',
    status: 'published',
    published_at: new Date(Date.now() - 86400000 * 5).toISOString(),
    created_at: new Date(Date.now() - 86400000 * 6).toISOString()
  }
];

const DEFAULT_FAQS: FaqItem[] = [
  {
    faq_id: 1,
    category: 'Portal Access',
    question: 'How do civil servants access the electronic letter portal?',
    answer: 'Authorized staff can register with their official employee number and sign in after directory clearance is activated by a System Administrator.',
    is_published: true,
    created_at: new Date().toISOString()
  },
  {
    faq_id: 2,
    category: 'Letter Tracking',
    question: 'How are official letters verified by the public or external offices?',
    answer: 'Every official document contains a cryptographic QR code and tracking number that can be validated at the /verify portal.',
    is_published: true,
    created_at: new Date().toISOString()
  }
];

const DEFAULT_INQUIRIES: ContactInquiry[] = [
  {
    inquiry_id: 1,
    sender_name: 'Meron Alemu',
    sender_email: 'meron.alemu@hosanna.gov.et',
    subject: 'Request for Woreda IT Infrastructure Assessment',
    message: 'We are requesting technical support to evaluate the LAN setup at the Lemo Woreda administrative offices.',
    inquiry_status: 'new',
    submitted_at: new Date(Date.now() - 3600000 * 4).toISOString()
  },
  {
    inquiry_id: 2,
    sender_name: 'Kassahun Tadesse',
    sender_email: 'kassahun.t@yahoo.com',
    subject: 'Inquiry regarding digital literacy workshop dates',
    message: 'Could the department provide the timetable for the upcoming high school robotics and coding initiative?',
    inquiry_status: 'resolved',
    submitted_at: new Date(Date.now() - 86400000).toISOString(),
    resolved_at: new Date().toISOString()
  }
];

export const WebsiteCmsManager: React.FC<WebsiteCmsManagerProps> = ({ onBackToDashboard }) => {
  const [activeTab, setActiveTab] = useState<'announcements' | 'faqs' | 'inquiries'>('announcements');
  const toast = useToast();

  // Announcements
  const {
    data: remoteAnnounce,
    isLoading: isAnnounceLoading,
    isError: isAnnounceError,
    refetch: refetchAnnounce,
  } = useGetAnnouncementsQuery();
  const [createAnnounceApi, { isLoading: isCreatingAnnouncement }] = useCreateAnnouncementMutation();
  const [publishAnnounceApi] = usePublishAnnouncementMutation();
  const [archiveAnnounceApi] = useArchiveAnnouncementMutation();
  const [isAnnounceModalOpen, setIsAnnounceModalOpen] = useState(false);
  const [announceTitle, setAnnounceTitle] = useState('');
  const [announceContent, setAnnounceContent] = useState('');
  const [announceError, setAnnounceError] = useState('');

  // FAQs
  const {
    data: remoteFaqs,
    isLoading: isFaqsLoading,
    isError: isFaqsError,
    refetch: refetchFaqs,
  } = useGetFaqsQuery();
  const [createFaqApi, { isLoading: isCreatingFaq }] = useCreateFaqMutation();
  const [deleteFaqApi] = useDeleteFaqMutation();
  const [isFaqModalOpen, setIsFaqModalOpen] = useState(false);
  const [faqQuestion, setFaqQuestion] = useState('');
  const [faqAnswer, setFaqAnswer] = useState('');
  const [faqCategory, setFaqCategory] = useState('General');
  const [faqError, setFaqError] = useState('');

  // Inquiries
  const {
    data: remoteInquiries,
    isLoading: isInquiriesLoading,
    isError: isInquiriesError,
    refetch: refetchInquiries,
  } = useGetContactInquiriesQuery();
  const [resolveInquiryApi] = useResolveContactInquiryMutation();
  const [cmsFeedback, setCmsFeedback] = useState<string | null>(null);

  const announcements = Array.isArray(remoteAnnounce?.data) ? remoteAnnounce.data : [];
  const faqs = Array.isArray(remoteFaqs?.data) ? remoteFaqs.data : [];
  const inquiries = Array.isArray(remoteInquiries?.data) ? remoteInquiries.data : [];

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setAnnounceError('');
    setCmsFeedback(null);

    const titleErr = validateTextRange(announceTitle, {
      label: 'Notice Headline',
      required: true,
      min: 3,
      max: 255,
    });
    const bodyErr = validateTextRange(announceContent, {
      label: 'Official Text',
      required: true,
      min: 5,
      max: 5000,
    });
    if (titleErr || bodyErr) {
      setAnnounceError(titleErr || bodyErr || 'Complete the notice headline and text.');
      return;
    }

    try {
      await createAnnounceApi({
        title: announceTitle.trim(),
        content: announceContent.trim(),
      }).unwrap();
      refetchAnnounce();
      toast.success('Announcement created.');
      setAnnounceTitle('');
      setAnnounceContent('');
      setIsAnnounceModalOpen(false);
    } catch (err) {
      const msg = getApiError(err).message || 'Could not create announcement on backend.';
      setAnnounceError(msg);
      toast.error(msg);
    }
  };

  const handlePublish = async (id: number) => {
    setCmsFeedback(null);
    try {
      await publishAnnounceApi(id).unwrap();
      refetchAnnounce();
    } catch {
      setCmsFeedback('Could not publish announcement.');
    }
  };

  const handleArchive = async (id: number) => {
    setCmsFeedback(null);
    try {
      await archiveAnnounceApi(id).unwrap();
      refetchAnnounce();
    } catch {
      setCmsFeedback('Could not archive announcement.');
    }
  };

  const handleCreateFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    setFaqError('');
    setCmsFeedback(null);

    const catErr = validateTextRange(faqCategory, {
      label: 'Category',
      required: false,
      min: 2,
      max: 100,
    });
    const qErr = validateTextRange(faqQuestion, {
      label: 'Question',
      required: true,
      min: 5,
      max: 500,
    });
    const aErr = validateTextRange(faqAnswer, {
      label: 'Answer',
      required: true,
      min: 5,
      max: 5000,
    });
    if (catErr || qErr || aErr) {
      setFaqError(catErr || qErr || aErr || 'Complete the question and answer.');
      return;
    }

    try {
      await createFaqApi({
        question: faqQuestion.trim(),
        answer: faqAnswer.trim(),
        category: faqCategory.trim() || 'General',
      }).unwrap();
      refetchFaqs();
      toast.success('FAQ created.');
      setFaqQuestion('');
      setFaqAnswer('');
      setIsFaqModalOpen(false);
    } catch (err) {
      const msg = getApiError(err).message || 'Could not create FAQ on backend.';
      setFaqError(msg);
      toast.error(msg);
    }
  };

  const handleDeleteFaq = async (id: number) => {
    setCmsFeedback(null);
    try {
      await deleteFaqApi(id).unwrap();
      refetchFaqs();
    } catch {
      setCmsFeedback('Could not delete FAQ on backend.');
    }
  };

  const handleResolveInquiry = async (id: number) => {
    setCmsFeedback(null);
    try {
      await resolveInquiryApi(id).unwrap();
      refetchInquiries();
    } catch {
      setCmsFeedback('Could not resolve contact inquiry on backend.');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in font-sans">
      {/* Top Header Card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 bg-white border border-slate-200 rounded-2xl shadow-sm">
        <div>
          <button
            type="button"
            onClick={onBackToDashboard}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-900 transition mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Dashboard Overview</span>
          </button>
          <h1 className="font-serif-executive text-2xl sm:text-3xl text-slate-900 flex items-center gap-2.5">
            <Globe className="w-7 h-7 text-emerald-600" />
            <span>Public Website &amp; Portal CMS</span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage public notices, citizen FAQs, and review incoming contact inquiries.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'announcements' && (
            <button
              type="button"
              onClick={() => {
                setAnnounceError('');
                setIsAnnounceModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Announcement</span>
            </button>
          )}

          {activeTab === 'faqs' && (
            <button
              type="button"
              onClick={() => {
                setFaqError('');
                setIsFaqModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add FAQ</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 bg-white px-6 pt-3 rounded-2xl border shadow-sm">
        <button
          type="button"
          onClick={() => setActiveTab('announcements')}
          className={`pb-3 px-4 text-xs font-bold border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'announcements'
              ? 'border-emerald-600 text-emerald-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Megaphone className="w-4 h-4" />
          <span>Announcements &amp; News ({announcements.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('faqs')}
          className={`pb-3 px-4 text-xs font-bold border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'faqs'
              ? 'border-emerald-600 text-emerald-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <HelpCircle className="w-4 h-4" />
          <span>Citizen FAQs ({faqs.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('inquiries')}
          className={`pb-3 px-4 text-xs font-bold border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'inquiries'
              ? 'border-emerald-600 text-emerald-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Inbox className="w-4 h-4" />
          <span>Contact Inquiries ({inquiries.filter((i) => i.inquiry_status === 'new').length} New)</span>
        </button>
      </div>

      {cmsFeedback && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
          {cmsFeedback}
        </div>
      )}

      {/* Tab 1: Announcements */}
      {activeTab === 'announcements' && (
        <div className="space-y-4">
          {isAnnounceError ? (
            <div className="p-4 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-between text-xs text-red-700">
              <span>Failed to load announcements from backend (`/announcements`).</span>
              <button
                type="button"
                onClick={() => refetchAnnounce()}
                className="px-3 py-1 rounded-lg bg-white border border-red-200 font-semibold cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : isAnnounceLoading ? (
            <div className="p-10 text-center bg-white rounded-2xl border border-slate-200 text-xs text-slate-500">
              Loading announcements from server...
            </div>
          ) : announcements.length === 0 ? (
            <div className="p-10 text-center bg-white rounded-2xl border border-slate-200 text-xs text-slate-500">
              No announcements published on the backend yet.
            </div>
          ) : (
          <div className="grid grid-cols-1 gap-4">
            {announcements.map((item) => (
              <div
                key={item.announcement_id}
                className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-start justify-between gap-4"
              >
                <div className="space-y-1.5 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        item.status === 'published'
                          ? 'bg-emerald-100 text-emerald-800'
                          : item.status === 'archived'
                          ? 'bg-slate-100 text-slate-600'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {item.status}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {item.published_at ? `Published: ${new Date(item.published_at).toLocaleDateString()}` : 'Draft'}
                    </span>
                  </div>

                  <h3 className="font-bold text-sm text-slate-900">{item.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.content}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {item.status !== 'published' && (
                    <button
                      type="button"
                      onClick={() => handlePublish(item.announcement_id)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 transition cursor-pointer"
                    >
                      Publish
                    </button>
                  )}
                  {item.status !== 'archived' && (
                    <button
                      type="button"
                      onClick={() => handleArchive(item.announcement_id)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                    >
                      Archive
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          )}
        </div>
      )}

      {/* Tab 2: FAQs */}
      {activeTab === 'faqs' && (
        isFaqsError ? (
          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-between text-xs text-red-700">
            <span>Failed to load FAQs from backend (`/faqs`).</span>
            <button
              type="button"
              onClick={() => refetchFaqs()}
              className="px-3 py-1 rounded-lg bg-white border border-red-200 font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : isFaqsLoading ? (
          <div className="p-10 text-center bg-white rounded-2xl border border-slate-200 text-xs text-slate-500">
            Loading FAQs from server...
          </div>
        ) : faqs.length === 0 ? (
          <div className="p-10 text-center bg-white rounded-2xl border border-slate-200 text-xs text-slate-500">
            No citizen FAQs configured on the backend yet.
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {faqs.map((faq) => (
            <div key={faq.faq_id} className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between">
              <div>
                <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold uppercase mb-2">
                  {faq.category}
                </span>
                <h4 className="font-bold text-sm text-slate-900 mb-2">{faq.question}</h4>
                <p className="text-xs text-slate-600 leading-relaxed">{faq.answer}</p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => handleDeleteFaq(faq.faq_id)}
                  className="text-xs text-rose-600 hover:text-rose-700 inline-flex items-center gap-1 font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove FAQ</span>
                </button>
              </div>
            </div>
          ))}
        </div>
        )
      )}

      {/* Tab 3: Inquiries */}
      {activeTab === 'inquiries' && (
        isInquiriesError ? (
          <div className="p-5 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-between gap-4 text-xs text-red-800">
            <div>
              <p className="font-bold">Backend Error Loading Contact Inquiries (`GET /contact-inquiries` returned 500)</p>
              <p className="text-red-700 mt-0.5">
                The backend Prisma query on `contactInquiry.findMany()` is currently failing on the server and must be fixed by the backend team.
              </p>
            </div>
            <button
              type="button"
              onClick={() => refetchInquiries()}
              className="px-3 py-1.5 rounded-lg bg-white border border-red-200 font-semibold text-red-700 shrink-0 cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : isInquiriesLoading ? (
          <div className="p-10 text-center bg-white rounded-2xl border border-slate-200 text-xs text-slate-500">
            Loading contact inquiries from server...
          </div>
        ) : inquiries.length === 0 ? (
          <div className="p-10 text-center bg-white rounded-2xl border border-slate-200 text-xs text-slate-500">
            No incoming contact inquiries found.
          </div>
        ) : (
        <div className="space-y-4">
          {inquiries.map((inq) => {
            const isResolved = inq.inquiry_status === 'resolved';
            return (
              <div
                key={inq.inquiry_id}
                className={`p-5 rounded-2xl bg-white border shadow-sm transition flex flex-col sm:flex-row sm:items-start justify-between gap-4 ${
                  isResolved ? 'border-slate-200 opacity-80' : 'border-emerald-300 ring-1 ring-emerald-200'
                }`}
              >
                <div className="space-y-1 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        isResolved ? 'bg-slate-100 text-slate-600' : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {inq.inquiry_status}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Submitted: {new Date(inq.submitted_at).toLocaleString()}
                    </span>
                  </div>

                  <h3 className="font-bold text-sm text-slate-900 mt-1">{inq.subject}</h3>
                  <div className="text-xs font-semibold text-slate-700">
                    From: {inq.sender_name} &bull; <span className="font-mono text-slate-500">{inq.sender_email}</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed mt-2 p-3 bg-slate-50 rounded-xl border border-slate-100">
                    "{inq.message}"
                  </p>
                </div>

                <div className="shrink-0 flex items-center">
                  {!isResolved ? (
                    <button
                      type="button"
                      onClick={() => handleResolveInquiry(inq.inquiry_id)}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Mark Resolved</span>
                    </button>
                  ) : (
                    <span className="text-xs text-slate-400 font-semibold inline-flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Resolved</span>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        )
      )}

      {/* New Announcement Modal */}
      {isAnnounceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900">Publish Official Notice</h3>
              <button onClick={() => setIsAnnounceModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateAnnouncement} noValidate className="p-5 space-y-3.5">
              {announceError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{announceError}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Notice Headline *</label>
                <input
                  type="text"
                  maxLength={255}
                  value={announceTitle}
                  onChange={(e) => {
                    setAnnounceTitle(e.target.value);
                    if (announceError) setAnnounceError('');
                  }}
                  placeholder="e.g. Zonal Digital Innovation Summit"
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Official Text *</label>
                <textarea
                  value={announceContent}
                  maxLength={5000}
                  onChange={(e) => {
                    setAnnounceContent(e.target.value);
                    if (announceError) setAnnounceError('');
                  }}
                  rows={4}
                  placeholder="Announcement body text..."
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isCreatingAnnouncement}
                  onClick={() => setIsAnnounceModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    isCreatingAnnouncement ||
                    announceTitle.trim().length < 3 ||
                    announceContent.trim().length < 5
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isCreatingAnnouncement && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isCreatingAnnouncement ? 'Publishing…' : 'Publish Notice'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New FAQ Modal */}
      {isFaqModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900">Add Portal FAQ</h3>
              <button onClick={() => setIsFaqModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateFaq} noValidate className="p-5 space-y-3.5">
              {faqError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{faqError}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                <input
                  type="text"
                  maxLength={100}
                  value={faqCategory}
                  onChange={(e) => setFaqCategory(e.target.value)}
                  placeholder="e.g. General, Letters, Passwords"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Question *</label>
                <input
                  type="text"
                  maxLength={500}
                  value={faqQuestion}
                  onChange={(e) => {
                    setFaqQuestion(e.target.value);
                    if (faqError) setFaqError('');
                  }}
                  placeholder="e.g. How can I reset my password?"
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Answer *</label>
                <textarea
                  value={faqAnswer}
                  maxLength={5000}
                  onChange={(e) => {
                    setFaqAnswer(e.target.value);
                    if (faqError) setFaqError('');
                  }}
                  rows={3}
                  placeholder="Detailed answer for users..."
                  required
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isCreatingFaq}
                  onClick={() => setIsFaqModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    isCreatingFaq || faqQuestion.trim().length < 5 || faqAnswer.trim().length < 5
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isCreatingFaq && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isCreatingFaq ? 'Saving…' : 'Save FAQ'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
export default WebsiteCmsManager;
