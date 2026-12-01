import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Send, Paperclip, MessageSquare, Loader2, Search, FileText } from 'lucide-react';
import { api } from '../../lib/api';
import { getSocket } from '../../lib/socket';
import { TableSkeleton } from '../../components/SkeletonLoader';
import { useRowAnimation } from '../../hooks/useRowAnimation';

export default function ChatPage() {
  const queryClient = useQueryClient();
  const [selectedConv, setSelectedConv] = useState(null);
  const [search, setSearch] = useState('');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const bottomRef = useRef(null);
  const convListRef = useRef(null);
  const msgListRef = useRef(null);

  const { data: convRes, isLoading: loadingConvs } = useQuery({
    queryKey: ['admin', 'conversations', search],
    queryFn: () =>
      api(`/admin/conversations${search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ''}`),
  });

  const conversations = Array.isArray(convRes?.data)
    ? convRes.data
    : convRes?.data?.conversations || [];

  const { data: msgRes, isLoading: loadingMsgs } = useQuery({
    queryKey: ['admin', 'conversations', selectedConv?.id, 'messages'],
    queryFn: () => api(`/admin/conversations/${selectedConv.id}/messages`),
    enabled: Boolean(selectedConv?.id),
  });

  const messages = Array.isArray(msgRes?.data)
    ? msgRes.data
    : msgRes?.data?.messages || [];

  useRowAnimation(convListRef, {
    selector: '[data-anim-id]',
    direction: 'left',
    deps: [conversations],
    resetKey: search,
    enabled: !loadingConvs,
  });

  useRowAnimation(msgListRef, {
    selector: '[data-anim-id]',
    direction: 'right',
    deps: [messages],
    resetKey: selectedConv?.id || '',
    enabled: Boolean(selectedConv?.id) && !loadingMsgs,
  });

  // Mark as read & scroll to bottom when conversation opens or new messages arrive
  useEffect(() => {
    if (!selectedConv?.id) return;
    const socket = getSocket();
    if (socket) {
      socket.emit('message:read', { conversation_id: selectedConv.id });
    }
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [selectedConv?.id, messages.length]);

  // Listen realtime incoming messages
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const onNewMessage = (msg) => {
      if (selectedConv?.id && msg?.conversation_id === selectedConv.id) {
        queryClient.invalidateQueries({
          queryKey: ['admin', 'conversations', selectedConv.id, 'messages'],
        });
        socket.emit('message:read', { conversation_id: selectedConv.id });
      }
      queryClient.invalidateQueries({ queryKey: ['admin', 'conversations'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'chat', 'unread'] });
    };
    socket.on('message:new', onNewMessage);
    return () => socket.off('message:new', onNewMessage);
  }, [selectedConv?.id, queryClient]);

  const sendMessage = useCallback(
    (payload) => {
      if (!selectedConv?.id) return;
      const socket = getSocket();
      if (!socket) {
        setErrorMsg('Koneksi realtime belum siap');
        return;
      }
      setSending(true);
      setErrorMsg('');
      const client_id =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random()}`;

      socket.emit(
        'message:send',
        {
          conversation_id: selectedConv.id,
          client_id,
          ...payload,
        },
        (ack) => {
          setSending(false);
          if (ack?.error) {
            setErrorMsg(ack.error);
          } else {
            setText('');
            queryClient.invalidateQueries({
              queryKey: ['admin', 'conversations', selectedConv.id, 'messages'],
            });
            queryClient.invalidateQueries({ queryKey: ['admin', 'conversations'] });
          }
        }
      );
    },
    [selectedConv?.id, queryClient]
  );

  const handleSendText = useCallback(
    (e) => {
      e.preventDefault();
      if (sending || !text.trim()) return;
      sendMessage({ isi: text.trim() });
    },
    [sending, text, sendMessage]
  );

  const handleFileUpload = useCallback(
    async (e) => {
      const file = e.target.files?.[0];
      if (!file || uploading || !selectedConv?.id) return;
      setUploading(true);
      setErrorMsg('');
      try {
        const fd = new FormData();
        fd.append('file', file);
        const res = await api('/chat/upload', { method: 'POST', body: fd });
        const d = res?.data || {};
        sendMessage({
          isi: text.trim() || null,
          lampiran: d.path || d.lampiran,
          lampiran_nama: d.nama || file.name,
          lampiran_tipe: d.tipe || file.type,
          lampiran_ukuran: d.ukuran || file.size,
        });
      } catch (err) {
        setErrorMsg(err?.message || 'Gagal mengunggah lampiran');
      } finally {
        setUploading(false);
        e.target.value = '';
      }
    },
    [uploading, selectedConv?.id, sendMessage, text]
  );

  if (loadingConvs) return <TableSkeleton rows={6} />;

  return (
    <div className="bg-surface rounded-3xl shadow-(--shadow-card) overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[620px] max-h-[calc(100vh-170px)]">
      {/* Left: Conversations List */}
      <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-border flex flex-col">
        <div className="p-4 border-b border-border">
          <div className="relative">
            <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari karyawan..."
              className="w-full pl-10 pr-4 py-2 rounded-full bg-surface-subtle border border-border text-sm font-medium focus:outline-none focus:border-ink"
            />
          </div>
        </div>

        <div ref={convListRef} className="flex-1 overflow-y-auto overflow-x-hidden divide-y divide-border/50">
          {conversations.length === 0 ? (
            <div className="p-8 text-center text-sm text-ink-muted">
              Belum ada percakapan.
            </div>
          ) : (
            conversations.map((conv) => {
              const isSelected = selectedConv?.id === conv.id;
              const initials = (conv.nama || '?')
                .split(' ')
                .map((p) => p[0])
                .join('')
                .slice(0, 2)
                .toUpperCase();
              return (
                <button
                  key={conv.id}
                  data-anim-id={conv.id}
                  type="button"
                  onClick={() => setSelectedConv(conv)}
                  className={`w-full p-4 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                    isSelected ? 'bg-sky-tint/70' : 'hover:bg-surface-subtle'
                  }`}
                >
                  {conv.foto_profil ? (
                    <img
                      src={conv.foto_profil}
                      alt={conv.nama}
                      className="w-10 h-10 rounded-full object-cover shrink-0 border border-border"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-butter flex items-center justify-center font-display font-extrabold text-xs text-ink shrink-0">
                      {initials}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-ink truncate">{conv.nama}</span>
                      {conv.unread_count > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-tomato text-white text-[11px] font-extrabold tabular-nums">
                          {conv.unread_count}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-ink-muted truncate mt-0.5">
                      {conv.last_message || 'Lampiran'}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right: Chat Area */}
      <div className="lg:col-span-8 flex flex-col bg-paper/40">
        {!selectedConv ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-ink-muted gap-3">
            <div className="w-16 h-16 rounded-full bg-surface flex items-center justify-center shadow-(--shadow-btn-subtle)">
              <MessageSquare className="w-7 h-7 text-sky" />
            </div>
            <h3 className="font-display font-extrabold text-lg text-ink">
              Pilih Percakapan
            </h3>
            <p className="text-sm max-w-xs">
              Pilih nama karyawan di sebelah kiri untuk membaca dan membalas pesan secara
              realtime.
            </p>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="p-4 bg-surface border-b border-border flex items-center justify-between">
              <div>
                <div className="font-display font-extrabold text-base text-ink">
                  {selectedConv.nama}
                </div>
                <div className="text-xs text-ink-muted">{selectedConv.nip_email}</div>
              </div>
            </div>

            {/* Messages */}
            <div ref={msgListRef} className="flex-1 overflow-y-auto overflow-x-hidden p-5 flex flex-col gap-3">
              {loadingMsgs ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin text-ink-muted" />
                </div>
              ) : messages.length === 0 ? (
                <div className="text-center text-xs text-ink-muted py-10">
                  Belum ada pesan dalam percakapan ini.
                </div>
              ) : (
                messages.map((m) => {
                  const isAdmin = m.pengirim_role === 'admin';
                  return (
                    <div
                      key={m.id}
                      data-anim-id={m.id}
                      className={`flex flex-col max-w-[75%] ${
                        isAdmin ? 'self-end items-end' : 'self-start items-start'
                      }`}
                    >
                      <div
                        className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed shadow-(--shadow-btn-subtle) ${
                          isAdmin
                            ? 'bg-ink text-white rounded-br-sm'
                            : 'bg-surface text-ink border border-border rounded-bl-sm'
                        }`}
                      >
                        {m.isi && <p className="whitespace-pre-wrap break-words">{m.isi}</p>}
                        {m.lampiran && (
                          <a
                            href={m.lampiran_url || '#'}
                            target="_blank"
                            rel="noreferrer"
                            className={`mt-1.5 inline-flex items-center gap-1.5 text-xs font-bold underline ${
                              isAdmin ? 'text-butter' : 'text-sky'
                            }`}
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>{m.lampiran_nama || 'Lihat Lampiran'}</span>
                          </a>
                        )}
                      </div>
                      <span className="text-[11px] font-mono text-ink-muted mt-1 px-1">
                        {m.dibuat_pada
                          ? new Date(m.dibuat_pada).toLocaleTimeString('id-ID', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : ''}
                      </span>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {/* Input Bar */}
            {errorMsg && (
              <div className="px-4 py-2 bg-status-alpha-bg text-status-alpha-text text-xs font-bold">
                {errorMsg}
              </div>
            )}
            <form
              onSubmit={handleSendText}
              className="p-3.5 bg-surface border-t border-border flex items-center gap-2.5"
            >
              <label
                className="p-2.5 rounded-full bg-surface-subtle text-ink hover:bg-border cursor-pointer shrink-0"
                title="Kirim lampiran"
              >
                {uploading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Paperclip className="w-5 h-5" />
                )}
                <input
                  type="file"
                  className="hidden"
                  disabled={uploading}
                  onChange={handleFileUpload}
                />
              </label>

              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Tulis balasan untuk karyawan..."
                className="flex-1 px-4 py-2.5 rounded-full bg-surface-subtle border border-border text-sm font-medium text-ink focus:outline-none focus:border-ink"
              />

              <button
                type="submit"
                disabled={sending || (!text.trim() && !uploading)}
                className="px-5 py-2.5 rounded-full bg-ink text-white text-sm font-extrabold shadow-(--shadow-btn) hover:bg-ink-soft inline-flex items-center gap-1.5 cursor-pointer"
              >
                {sending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span className="hidden sm:inline">Kirim</span>
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
