'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  X,
  Send,
  MessageSquare,
  Plus,
  Users,
  User as UserIcon,
  Search,
  Check,
  UserPlus,
  FileText,
  Hash,
  ChevronRight,
  RefreshCw,
  Clock,
  Sparkles,
  Info,
  ArrowLeft
} from 'lucide-react';
import { useAppSelector } from '@/store';
import {
  useGetConversationsQuery,
  useCreateConversationMutation,
  useGetMessagesQuery,
  useSendMessageMutation,
  useGetConversationMembersQuery,
  Conversation,
  ChatMessage
} from '@/modules/messagemodule/services/messageApi';
import { useGetUsersQuery } from '@/modules/authmodule/services/authApi';
import { useSocket } from '@/modules/messagemodule/hooks/useSocket';
import { PRESET_GOVERNMENT_USERS } from '@/modules/authmodule/features/authSlice';
import { User } from '@/types/auth';

interface MessagingDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialLetterId?: number;
  initialLetterSubject?: string;
}

export const MessagingDrawer: React.FC<MessagingDrawerProps> = ({
  isOpen,
  onClose,
  initialLetterId,
  initialLetterSubject
}) => {
  const currentUser = useAppSelector((state) => state.auth.user);
  const currentUserId = currentUser?.id ?? currentUser?.user_id ?? 1;
  const { socket, isConnected } = useSocket();

  // RTK Query: Live Conversations & Users
  const {
    data: convData,
    isLoading: isConvLoading,
    refetch: refetchConversations
  } = useGetConversationsQuery(undefined, { skip: !isOpen });

  const { data: usersData, isLoading: isUsersLoading } = useGetUsersQuery(undefined, { skip: !isOpen });

  const [createConversationApi, { isLoading: isCreatingConv }] = useCreateConversationMutation();
  const [sendMessageApi, { isLoading: isSending }] = useSendMessageMutation();

  // Normalize Users List (Live API + Fallback to government personas if offline)
  const availableUsers: User[] = useMemo(() => {
    const list: User[] = [];
    if (usersData?.data && usersData.data.length > 0) {
      usersData.data.forEach((u: any) => {
        list.push({
          id: u.id ?? u.user_id,
          user_id: u.user_id ?? u.id,
          full_name: u.full_name || `${u.first_name || ''} ${u.last_name || ''}`.trim() || u.email,
          username: u.username || u.email?.split('@')[0] || `user_${u.id}`,
          email: u.email || '',
          role: u.role || 'Officer',
          position_title: u.position_title || u.role || 'Staff Member',
          directory_name: u.directory_name || u.directory?.name || 'Science & IT Dept'
        });
      });
    }

    // Ensure preset government users are accessible if list is minimal
    if (list.length <= 1) {
      Object.values(PRESET_GOVERNMENT_USERS).forEach((preset) => {
        if (!list.some((existing) => existing.id === preset.id || existing.email === preset.email)) {
          list.push(preset);
        }
      });
    }

    return list;
  }, [usersData]);

  // Real conversations from Live API
  const conversations: Conversation[] = useMemo(() => {
    return convData?.data || [];
  }, [convData]);

  // State Management
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [inputText, setInputText] = useState('');
  const [searchFilter, setSearchFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'direct' | 'group'>('all');
  const [localMessages, setLocalMessages] = useState<ChatMessage[]>([]);

  // "Start New Conversation" State
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [newChatType, setNewChatType] = useState<'direct' | 'group' | 'letter'>('direct');
  const [recipientSearch, setRecipientSearch] = useState('');
  const [selectedRecipientId, setSelectedRecipientId] = useState<number | null>(null);
  const [selectedGroupMemberIds, setSelectedGroupMemberIds] = useState<number[]>([]);
  const [newGroupName, setNewGroupName] = useState('');
  const [creationError, setCreationError] = useState<string | null>(null);

  // Map to cache other member names for direct conversations
  const [directMemberNames, setDirectMemberNames] = useState<Record<number, string>>({});

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Active Conversation Members Query
  const { data: activeMembersData } = useGetConversationMembersQuery(activeConvId as number, {
    skip: !isOpen || !activeConvId
  });

  // Query Messages for active conversation
  const {
    data: remoteMessagesData,
    isLoading: isMessagesLoading,
    refetch: refetchMessages
  } = useGetMessagesQuery(activeConvId as number, {
    skip: !isOpen || !activeConvId
  });

  // Automatically select the first conversation when list loads
  useEffect(() => {
    if (conversations.length > 0) {
      if (!activeConvId || !conversations.some((c) => c.conversation_id === activeConvId)) {
        setActiveConvId(conversations[0].conversation_id);
      }
    } else {
      setActiveConvId(null);
    }
  }, [conversations, activeConvId]);

  // If opened with initialLetterId, prompt to discuss letter
  useEffect(() => {
    if (initialLetterId && isOpen) {
      setIsCreatingNew(true);
      setNewChatType('letter');
      setNewGroupName(initialLetterSubject ? `Discussion: ${initialLetterSubject}` : `Letter #${initialLetterId} Review`);
    }
  }, [initialLetterId, initialLetterSubject, isOpen]);

  // Sync messages from Remote API
  useEffect(() => {
    if (remoteMessagesData?.data) {
      setLocalMessages(remoteMessagesData.data);
    }
  }, [remoteMessagesData]);

  // Update cached direct conversation title from activeMembersData
  useEffect(() => {
    if (activeConvId && activeMembersData?.data) {
      const other = activeMembersData.data.find(
        (m) => m.user_id !== currentUserId && (m.user?.first_name || m.user?.last_name)
      );
      if (other?.user) {
        const name = `${other.user.first_name} ${other.user.last_name}`.trim();
        if (name) {
          setDirectMemberNames((prev) => ({ ...prev, [activeConvId]: name }));
        }
      }
    }
  }, [activeConvId, activeMembersData, currentUserId]);

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [localMessages]);

  // Real-time socket message handler
  useEffect(() => {
    if (!socket) return;

    const handleIncomingMessage = (msg: ChatMessage) => {
      if (msg.conversation_id === activeConvId) {
        setLocalMessages((prev) => {
          if (prev.some((m) => m.message_id === msg.message_id)) return prev;
          return [...prev, msg];
        });
      }
      refetchConversations();
    };

    socket.on('message:received', handleIncomingMessage);
    socket.on('message:new', handleIncomingMessage);

    return () => {
      socket.off('message:received', handleIncomingMessage);
      socket.off('message:new', handleIncomingMessage);
    };
  }, [socket, activeConvId, refetchConversations]);

  if (!isOpen) return null;

  const activeConv = conversations.find((c) => c.conversation_id === activeConvId);

  // Helper to resolve conversation display title
  const getConversationTitle = (conv: Conversation): string => {
    if (conv.conversation_name) {
      return conv.conversation_name;
    }
    if (conv.conversation_type === 'direct') {
      if (directMemberNames[conv.conversation_id]) {
        return directMemberNames[conv.conversation_id];
      }
      // Try resolving from creator or available users
      if (conv.created_by !== currentUserId) {
        const creatorUser = availableUsers.find((u) => u.id === conv.created_by);
        if (creatorUser) return creatorUser.full_name;
      }
      return 'Direct Message';
    }
    if (conv.conversation_type === 'letter' && conv.letter_id) {
      return `Letter #${conv.letter_id} Discussion`;
    }
    return 'Group Directive Channel';
  };

  // Helper to format timestamps
  const formatTime = (isoString?: string): string => {
    if (!isoString) return '';
    try {
      const date = new Date(isoString);
      if (isNaN(date.getTime())) return isoString;
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return isoString;
    }
  };

  // Handlers for sending messages
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || !activeConvId) return;

    const text = inputText.trim();
    setInputText('');

    // Instant optimistic update
    const optimisticMessage: ChatMessage = {
      message_id: Date.now(),
      conversation_id: activeConvId,
      sender_id: currentUserId,
      sender_name: currentUser?.full_name || 'You',
      sender_role: currentUser?.role || 'Officer',
      sender: {
        user_id: currentUserId,
        first_name: currentUser?.first_name || currentUser?.full_name || 'Officer',
        last_name: currentUser?.last_name || '',
        email: currentUser?.email
      },
      message_text: text,
      sent_at: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setLocalMessages((prev) => [...prev, optimisticMessage]);

    try {
      const res = await sendMessageApi({
        conversation_id: activeConvId,
        message_text: text
      }).unwrap();

      if (socket && isConnected) {
        socket.emit('message:send', {
          conversation_id: activeConvId,
          message_id: res.data?.message_id,
          message_text: text,
          sender_id: currentUserId,
          sender_name: currentUser?.full_name
        });
      }
    } catch (err: any) {
      console.warn('Live API send message failed; local state preserved', err);
    }
  };

  // Handler for creating a new conversation according to OpenAPI 3.0.3 specification
  const handleCreateConversationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreationError(null);

    try {
      if (newChatType === 'direct') {
        if (!selectedRecipientId) {
          setCreationError('Please select an officer to message.');
          return;
        }

        const selectedUser = availableUsers.find((u) => u.id === selectedRecipientId);
        const res = await createConversationApi({
          conversation_type: 'direct',
          member_ids: [selectedRecipientId] // Required by API design: array of user ids
        }).unwrap();

        if (res.data?.conversation_id) {
          if (selectedUser) {
            setDirectMemberNames((prev) => ({
              ...prev,
              [res.data.conversation_id]: selectedUser.full_name
            }));
          }
          setActiveConvId(res.data.conversation_id);
          setIsCreatingNew(false);
          setSelectedRecipientId(null);
          refetchConversations();
        }
      } else if (newChatType === 'group' || newChatType === 'letter') {
        if (!newGroupName.trim()) {
          setCreationError('Please provide a channel title.');
          return;
        }
        if (selectedGroupMemberIds.length === 0) {
          setCreationError('Please select at least one colleague to add to the channel.');
          return;
        }

        const res = await createConversationApi({
          conversation_type: newChatType,
          conversation_name: newGroupName.trim(),
          letter_id: newChatType === 'letter' ? initialLetterId : undefined,
          member_ids: selectedGroupMemberIds // Required by API design
        }).unwrap();

        if (res.data?.conversation_id) {
          setActiveConvId(res.data.conversation_id);
          setIsCreatingNew(false);
          setNewGroupName('');
          setSelectedGroupMemberIds([]);
          refetchConversations();
        }
      }
    } catch (err: any) {
      console.error('Failed to create conversation:', err);
      const msg = err?.data?.error?.message || err?.data?.message || 'Unable to establish conversation on the official server.';
      setCreationError(msg);
    }
  };

  // Filter conversations
  const filteredConversations = conversations.filter((c) => {
    if (categoryFilter === 'direct' && c.conversation_type !== 'direct') return false;
    if (categoryFilter === 'group' && c.conversation_type !== 'group' && c.conversation_type !== 'letter') return false;

    if (!searchFilter.trim()) return true;
    const q = searchFilter.toLowerCase();
    const title = getConversationTitle(c).toLowerCase();
    const lastMsg = (c.last_message || '').toLowerCase();
    return title.includes(q) || lastMsg.includes(q);
  });

  // Filter available users for recipient selection
  const eligibleRecipients = availableUsers.filter((u) => {
    // Exclude current user from recipient list
    if (u.id === currentUserId) return false;
    if (!recipientSearch.trim()) return true;
    const q = recipientSearch.toLowerCase();
    return (
      u.full_name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.role && u.role.toLowerCase().includes(q)) ||
      (u.directory_name && u.directory_name.toLowerCase().includes(q))
    );
  });

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/70 backdrop-blur-sm animate-fade-in font-sans">
      <div className="bg-slate-900 border-l border-slate-800 shadow-2xl w-full max-w-3xl h-full flex flex-col overflow-hidden animate-slide-left">
        {/* Top Drawer Header */}
        <div className="h-16 px-6 border-b border-slate-800 flex items-center justify-between bg-slate-950/90 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shadow-inner">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-white tracking-wide">
                  Internal Directives & Messaging
                </h3>
                <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Live Official Chat
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Central Ethiopia Regional State &bull; Hadiya Zone Administration
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => refetchConversations()}
              className="text-slate-400 hover:text-white p-2 rounded-lg hover:bg-slate-800 transition"
              title="Refresh Channels"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-white p-2 rounded-lg hover:bg-slate-800 transition"
              title="Close Drawer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Drawer Main Grid: Left Channels / Contacts List + Right Active Chat */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left Column: Conversations List */}
          <div className="w-72 border-r border-slate-800 bg-slate-950/60 flex flex-col shrink-0">
            {/* Action Bar: New Conversation Trigger */}
            <div className="p-3 border-b border-slate-800 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setIsCreatingNew(true);
                  setCreationError(null);
                }}
                className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center justify-center gap-2 transition shadow-md shadow-emerald-950/30 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>New Directive / Message</span>
              </button>

              {/* Search Bar */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder="Search directives & officers..."
                  className="w-full pl-8 pr-2.5 py-1.5 bg-slate-800/80 border border-slate-700/60 rounded-lg text-slate-200 text-xs placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              {/* Tabs: All / Direct / Groups */}
              <div className="flex p-0.5 bg-slate-850 rounded-lg border border-slate-800 text-[11px] font-medium text-slate-400">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('all')}
                  className={`flex-1 py-1 rounded-md transition ${categoryFilter === 'all' ? 'bg-slate-750 text-white shadow-xs font-semibold' : 'hover:text-slate-200'}`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setCategoryFilter('direct')}
                  className={`flex-1 py-1 rounded-md transition ${categoryFilter === 'direct' ? 'bg-slate-750 text-white shadow-xs font-semibold' : 'hover:text-slate-200'}`}
                >
                  Direct
                </button>
                <button
                  type="button"
                  onClick={() => setCategoryFilter('group')}
                  className={`flex-1 py-1 rounded-md transition ${categoryFilter === 'group' ? 'bg-slate-750 text-white shadow-xs font-semibold' : 'hover:text-slate-200'}`}
                >
                  Channels
                </button>
              </div>
            </div>

            {/* Conversation List */}
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {isConvLoading ? (
                <div className="p-8 text-center text-slate-500 text-xs flex flex-col items-center gap-2">
                  <RefreshCw className="w-5 h-5 animate-spin text-emerald-500" />
                  <span>Loading conversations...</span>
                </div>
              ) : filteredConversations.length === 0 ? (
                <div className="p-6 text-center text-slate-500 text-xs flex flex-col items-center gap-2">
                  <MessageSquare className="w-6 h-6 text-slate-600" />
                  <p className="font-medium text-slate-400">No conversations found</p>
                  <p className="text-[11px] text-slate-500">
                    Click &ldquo;New Directive / Message&rdquo; above to select an officer or channel.
                  </p>
                </div>
              ) : (
                filteredConversations.map((conv) => {
                  const isActive = conv.conversation_id === activeConvId;
                  const title = getConversationTitle(conv);
                  const isDirect = conv.conversation_type === 'direct';
                  const isLetter = conv.conversation_type === 'letter';

                  return (
                    <button
                      key={conv.conversation_id}
                      onClick={() => setActiveConvId(conv.conversation_id)}
                      className={`w-full text-left p-2.5 rounded-xl transition-all flex items-start gap-2.5 ${
                        isActive
                          ? 'bg-emerald-500/15 border border-emerald-500/35 text-white shadow-sm'
                          : 'hover:bg-slate-800/60 text-slate-400 hover:text-slate-200 border border-transparent'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                          isActive
                            ? 'bg-emerald-500 text-slate-950 font-bold shadow-md shadow-emerald-500/20'
                            : 'bg-slate-800 text-slate-300 border border-slate-700/60'
                        }`}
                      >
                        {isLetter ? (
                          <FileText className="w-4 h-4" />
                        ) : isDirect ? (
                          <UserIcon className="w-4 h-4" />
                        ) : (
                          <Users className="w-4 h-4" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold truncate text-slate-200">
                            {title}
                          </span>
                          <span className="text-[10px] text-slate-500 shrink-0 ml-1">
                            {formatTime(conv.created_at)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">
                          {conv.last_message || (isDirect ? 'Direct 1-on-1 official chat' : 'Directive channel active')}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Active Chat or Recipient Picker */}
          <div className="flex-1 flex flex-col bg-slate-950/40 relative">
            {/* "New Conversation / Select Recipient" Modal Overlay */}
            {isCreatingNew ? (
              <div className="absolute inset-0 z-20 bg-slate-900 flex flex-col animate-fade-in">
                {/* Creator Header */}
                <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setIsCreatingNew(false)}
                      className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div>
                      <h4 className="text-sm font-bold text-white">Start New Directive or Conversation</h4>
                      <p className="text-xs text-slate-400">Choose who to send a directive or message to</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsCreatingNew(false)}
                    className="text-slate-400 hover:text-white"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Mode Selector Tabs */}
                <div className="px-6 pt-4 border-b border-slate-800 bg-slate-900/80">
                  <div className="flex gap-4">
                    <button
                      type="button"
                      onClick={() => {
                        setNewChatType('direct');
                        setCreationError(null);
                      }}
                      className={`pb-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition ${
                        newChatType === 'direct'
                          ? 'border-emerald-500 text-emerald-400'
                          : 'border-transparent text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <UserIcon className="w-4 h-4" />
                      <span>Direct Message (1-on-1)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNewChatType('group');
                        setCreationError(null);
                      }}
                      className={`pb-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition ${
                        newChatType === 'group'
                          ? 'border-emerald-500 text-emerald-400'
                          : 'border-transparent text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Users className="w-4 h-4" />
                      <span>Group Directive Channel</span>
                    </button>
                    {initialLetterId && (
                      <button
                        type="button"
                        onClick={() => {
                          setNewChatType('letter');
                          setCreationError(null);
                        }}
                        className={`pb-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition ${
                          newChatType === 'letter'
                            ? 'border-emerald-500 text-emerald-400'
                            : 'border-transparent text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <FileText className="w-4 h-4" />
                        <span>Letter #{initialLetterId} Review</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Form Body */}
                <form onSubmit={handleCreateConversationSubmit} className="flex-1 flex flex-col p-6 overflow-hidden">
                  {creationError && (
                    <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                      <Info className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>{creationError}</span>
                    </div>
                  )}

                  {newChatType === 'direct' ? (
                    /* DIRECT MESSAGE RECIPIENT SELECTOR */
                    <div className="flex-1 flex flex-col overflow-hidden space-y-3">
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-200 flex items-center justify-between">
                          <span>Select Officer / Recipient</span>
                          <span className="text-[11px] font-normal text-slate-400">
                            {eligibleRecipients.length} colleagues available
                          </span>
                        </label>
                        <div className="relative">
                          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={recipientSearch}
                            onChange={(e) => setRecipientSearch(e.target.value)}
                            placeholder="Filter by name, email, or role..."
                            className="w-full pl-9 pr-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-white text-xs placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                      </div>

                      {/* Recipient Officers List */}
                      <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                        {eligibleRecipients.length === 0 ? (
                          <div className="p-8 text-center text-slate-500 text-xs">
                            No matching officers found.
                          </div>
                        ) : (
                          eligibleRecipients.map((officer) => {
                            const isSelected = selectedRecipientId === officer.id;
                            return (
                              <button
                                key={officer.id}
                                type="button"
                                onClick={() => setSelectedRecipientId(officer.id)}
                                className={`w-full text-left p-3 rounded-xl border transition flex items-center justify-between cursor-pointer ${
                                  isSelected
                                    ? 'bg-emerald-500/15 border-emerald-500 text-white shadow-sm'
                                    : 'bg-slate-800/60 hover:bg-slate-800 border-slate-700/60 text-slate-300'
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div
                                    className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                                      isSelected
                                        ? 'bg-emerald-500 text-slate-950'
                                        : 'bg-slate-700 text-emerald-400 border border-slate-600'
                                    }`}
                                  >
                                    {officer.full_name
                                      ? officer.full_name.substring(0, 2).toUpperCase()
                                      : 'OF'}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span className="font-semibold text-xs text-white truncate">
                                        {officer.full_name}
                                      </span>
                                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-700/80 text-emerald-400 border border-slate-600/80 shrink-0">
                                        {officer.role}
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-slate-400 truncate mt-0.5">
                                      {officer.email || officer.position_title}
                                    </div>
                                  </div>
                                </div>
                                <div
                                  className={`w-5 h-5 rounded-full flex items-center justify-center border transition shrink-0 ml-2 ${
                                    isSelected
                                      ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                                      : 'border-slate-600'
                                  }`}
                                >
                                  {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>

                      {/* Action Button */}
                      <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setIsCreatingNew(false)}
                          className="px-4 py-2 rounded-xl text-xs text-slate-400 hover:text-white"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={!selectedRecipientId || isCreatingConv}
                          className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs disabled:opacity-50 transition shadow-md shadow-emerald-950/30 flex items-center gap-2 cursor-pointer"
                        >
                          {isCreatingConv ? (
                            <>
                              <RefreshCw className="w-4 h-4 animate-spin" />
                              <span>Establishing Channel...</span>
                            </>
                          ) : (
                            <>
                              <MessageSquare className="w-4 h-4" />
                              <span>Start Direct Message</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* GROUP / LETTER CHANNEL CREATOR */
                    <div className="flex-1 flex flex-col overflow-hidden space-y-4">
                      <div>
                        <label className="text-xs font-bold text-slate-200 block mb-1">
                          Channel Title / Directive Topic *
                        </label>
                        <input
                          type="text"
                          value={newGroupName}
                          onChange={(e) => setNewGroupName(e.target.value)}
                          placeholder="e.g. Zonal Fiber Infrastructure Taskforce"
                          className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-white text-xs placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          required
                        />
                      </div>

                      <div className="flex-1 flex flex-col overflow-hidden space-y-2">
                        <label className="text-xs font-bold text-slate-200 flex items-center justify-between">
                          <span>Select Colleagues to Include *</span>
                          <span className="text-[11px] font-normal text-emerald-400">
                            {selectedGroupMemberIds.length} officers selected
                          </span>
                        </label>
                        <div className="relative">
                          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={recipientSearch}
                            onChange={(e) => setRecipientSearch(e.target.value)}
                            placeholder="Search colleagues to add..."
                            className="w-full pl-9 pr-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-white text-xs placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          />
                        </div>

                        {/* Officers Multi-select */}
                        <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                          {eligibleRecipients.map((officer) => {
                            const isChecked = selectedGroupMemberIds.includes(officer.id);
                            return (
                              <button
                                key={officer.id}
                                type="button"
                                onClick={() => {
                                  if (isChecked) {
                                    setSelectedGroupMemberIds((prev) =>
                                      prev.filter((id) => id !== officer.id)
                                    );
                                  } else {
                                    setSelectedGroupMemberIds((prev) => [...prev, officer.id]);
                                  }
                                }}
                                className={`w-full text-left p-2.5 rounded-xl border transition flex items-center justify-between cursor-pointer ${
                                  isChecked
                                    ? 'bg-emerald-500/15 border-emerald-500 text-white'
                                    : 'bg-slate-800/60 hover:bg-slate-800 border-slate-700/60 text-slate-300'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div
                                    className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-[11px] shrink-0 ${
                                      isChecked
                                        ? 'bg-emerald-500 text-slate-950'
                                        : 'bg-slate-700 text-slate-300'
                                    }`}
                                  >
                                    {officer.full_name
                                      ? officer.full_name.substring(0, 2).toUpperCase()
                                      : 'OF'}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold truncate text-white">
                                      {officer.full_name}
                                    </div>
                                    <div className="text-[10px] text-slate-400 truncate">
                                      {officer.role} &bull; {officer.email}
                                    </div>
                                  </div>
                                </div>
                                <div
                                  className={`w-4 h-4 rounded flex items-center justify-center border transition shrink-0 ${
                                    isChecked
                                      ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                                      : 'border-slate-600'
                                  }`}
                                >
                                  {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Action Button */}
                      <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setIsCreatingNew(false)}
                          className="px-4 py-2 rounded-xl text-xs text-slate-400 hover:text-white"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={
                            !newGroupName.trim() ||
                            selectedGroupMemberIds.length === 0 ||
                            isCreatingConv
                          }
                          className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs disabled:opacity-50 transition shadow-md shadow-emerald-950/30 flex items-center gap-2 cursor-pointer"
                        >
                          {isCreatingConv ? (
                            <>
                              <RefreshCw className="w-4 h-4 animate-spin" />
                              <span>Creating Channel...</span>
                            </>
                          ) : (
                            <>
                              <Users className="w-4 h-4" />
                              <span>Create Group Directive</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </form>
              </div>
            ) : null}

            {/* Active Conversation Chat View */}
            {activeConv ? (
              <>
                {/* Active Header */}
                <div className="px-5 py-3 border-b border-slate-800 bg-slate-950/80 flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center font-bold text-xs">
                      {activeConv.conversation_type === 'direct' ? (
                        <UserIcon className="w-4 h-4" />
                      ) : activeConv.conversation_type === 'letter' ? (
                        <FileText className="w-4 h-4" />
                      ) : (
                        <Users className="w-4 h-4" />
                      )}
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-white flex items-center gap-2">
                        <span>{getConversationTitle(activeConv)}</span>
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-800 text-slate-400 border border-slate-700">
                          {activeConv.conversation_type === 'direct'
                            ? '1-on-1 Direct'
                            : activeConv.conversation_type === 'letter'
                            ? `Letter #${activeConv.letter_id}`
                            : 'Group Directive'}
                        </span>
                      </h4>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {activeMembersData?.data
                          ? `${activeMembersData.data.length} registered participant${
                              activeMembersData.data.length === 1 ? '' : 's'
                            }`
                          : 'Official Zonal Correspondence Channel'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => refetchMessages()}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
                    title="Refresh Messages"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Message Stream */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
                  {isMessagesLoading ? (
                    <div className="h-full flex flex-col items-center justify-center text-slate-500 text-xs gap-2">
                      <RefreshCw className="w-5 h-5 animate-spin text-emerald-500" />
                      <span>Loading correspondence...</span>
                    </div>
                  ) : localMessages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-slate-500 text-xs text-center p-6 space-y-2">
                      <div className="w-12 h-12 rounded-2xl bg-slate-800/80 border border-slate-700/60 flex items-center justify-center text-slate-400">
                        <MessageSquare className="w-6 h-6" />
                      </div>
                      <p className="font-semibold text-slate-300">No messages yet in this conversation</p>
                      <p className="text-[11px] text-slate-500 max-w-xs">
                        Start the directive by typing your note or instruction below.
                      </p>
                    </div>
                  ) : (
                    localMessages.map((msg) => {
                      const isMe = msg.sender_id === currentUserId;
                      const senderName = isMe
                        ? 'You'
                        : msg.sender
                        ? `${msg.sender.first_name} ${msg.sender.last_name}`.trim() || msg.sender.email
                        : msg.sender_name || `Officer #${msg.sender_id}`;

                      return (
                        <div
                          key={msg.message_id}
                          className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} group`}
                        >
                          <div className="flex items-center gap-1.5 mb-1 px-1">
                            <span className="text-[11px] font-semibold text-slate-300">
                              {senderName}
                            </span>
                            {msg.sender_role && (
                              <span className="text-[9px] px-1.5 py-0.2 rounded bg-slate-800 text-slate-400 border border-slate-700">
                                {msg.sender_role}
                              </span>
                            )}
                            <span className="text-[10px] text-slate-500">
                              {formatTime(msg.sent_at)}
                            </span>
                          </div>

                          <div
                            className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed ${
                              isMe
                                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-tr-xs shadow-md shadow-emerald-700/20'
                                : 'bg-slate-800 border border-slate-700/80 text-slate-100 rounded-tl-xs shadow-sm'
                            }`}
                          >
                            {msg.message_text}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Message Input Bar */}
                <form
                  onSubmit={handleSendMessage}
                  className="p-3 border-t border-slate-800 bg-slate-900/90 flex items-center gap-2 shrink-0"
                >
                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder={`Message ${getConversationTitle(activeConv)}...`}
                    className="flex-1 px-3.5 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-white text-xs placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="submit"
                    disabled={!inputText.trim() || isSending}
                    className="p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50 transition shadow-sm cursor-pointer"
                    title="Send Message"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </>
            ) : (
              <div className="h-full flex flex-col items-center justify-center p-8 text-center text-slate-500 text-xs">
                <div className="w-14 h-14 rounded-2xl bg-slate-800/80 border border-slate-700/60 flex items-center justify-center text-emerald-400 mb-3 shadow-inner">
                  <MessageSquare className="w-7 h-7" />
                </div>
                <h4 className="text-sm font-bold text-white mb-1">
                  Select or Start a Conversation
                </h4>
                <p className="text-slate-400 max-w-sm mb-4">
                  Choose a colleague or channel from the left sidebar, or click below to start a new directive message.
                </p>
                <button
                  type="button"
                  onClick={() => setIsCreatingNew(true)}
                  className="py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center gap-2 transition cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Choose Officer to Message</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default MessagingDrawer;
