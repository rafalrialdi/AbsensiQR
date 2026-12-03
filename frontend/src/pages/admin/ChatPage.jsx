import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import {
  SendHorizontal,
  Camera,
  Paperclip,
  MessageSquare,
  Loader2,
  Search,
  FileText,
  Check,
  CheckCheck,
  ChevronLeft,
  MoreVertical,
  CalendarClock,
  ArrowLeftRight,
  KeyRound,
  Download,
  Image as ImageIcon,
  X,
  Lock,
  Calendar,
  Clock,
  Info,
} from 'lucide-react';
import { api } from '../../lib/api';
import { getSocket } from '../../lib/socket';
import { TableSkeleton } from '../../components/SkeletonLoader';
import { useRowAnimation } from '../../hooks/useRowAnimation';

const AVATAR_TONES = [
  'bg-[#005EB5] text-white',
  'bg-saffron text-ink',
  'bg-pink text-ink',
  'bg-lilac text-ink',
  'bg-[#D6E3FF] text-[#005EB5]',
  'bg-status-hadir-bg text-status-hadir-text',
  'bg-butter text-ink',
];

const pad = (n) => String(n).padStart(2, '0');

function initialsOf(name) {
  return (name || '?')
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function clockOf(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function isSameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatListTime(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  if (isSameDay(d, now)) return clockOf(d);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(d, yesterday)) return 'Kemarin';
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(d);
}

function formatDayLabel(value) {
  const d = new Date(value);
  const now = new Date();
  if (isSameDay(d, now)) return 'HARI INI';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(d, yesterday)) return 'KEMARIN';
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
    .format(d)
    .toUpperCase();
}

function formatSize(bytes) {
  const n = Number(bytes);
  if (!n || Number.isNaN(n)) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

function typeLabel(tipe, nama) {
  const t = (tipe || '').toLowerCase();
  if (t === 'application/pdf' || /\.pdf$/i.test(nama || '')) return 'Dokumen PDF';
  if (t.startsWith('image/')) return 'Gambar';
  if (t.includes('word') || /\.docx?$/i.test(nama || '')) return 'Dokumen Word';
  if (t.includes('sheet') || /\.xlsx?$/i.test(nama || '')) return 'Spreadsheet';
  return 'Lampiran';
}

const isImageAttachment = (m) =>
  Boolean(m.lampiran) && (m.lampiran_tipe || '').toLowerCase().startsWith('image/');

export default function ChatPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [selectedConv, setSelectedConv] = useState(null);
  const [search, setSearch] = useState('');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [attachModal, setAttachModal] = useState(null); // { lampiran_path, lampiran_nama }
  const [attachForm, setAttachForm] = useState({ shift_id: '', status: 'Izin', catatan: '' });
  const [attachError, setAttachError] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [actionsOpen, setActionsOpen] = useState(false);
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const convListRef = useRef(null);
  const msgListRef = useRef(null);

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  }, []);

  const { data: convRes, isLoading: loadingConvs } = useQuery({
    queryKey: ['admin', 'conversations', search],
    queryFn: () =>
      api(`/admin/conversations${search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ''}`),
  });

  const conversations = useMemo(
    () => (Array.isArray(convRes?.data) ? convRes.data : convRes?.data?.conversations || []),
    [convRes]
  );

  const { data: msgRes, isLoading: loadingMsgs } = useQuery({
    queryKey: ['admin', 'conversations', selectedConv?.id, 'messages'],
    queryFn: () => api(`/admin/conversations/${selectedConv.id}/messages`),
    enabled: Boolean(selectedConv?.id),
  });

  const { data: shiftsRes } = useQuery({
    queryKey: ['admin', 'shifts'],
    queryFn: () => api('/admin/shifts'),
    enabled: Boolean(selectedConv?.id),
  });

  const shifts = useMemo(
    () => (shiftsRes?.data?.shifts || []).filter((s) => s.aktif),
    [shiftsRes]
  );

  const messages = useMemo(
    () => (Array.isArray(msgRes?.data) ? msgRes.data : msgRes?.data?.messages || []),
    [msgRes]
  );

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
    const el = msgListRef.current;
    if (!el) return;
    // Desktop: the stream is its own scroll container.
    // Mobile: the page scrolls, so jump the window instead.
    if (window.matchMedia('(min-width: 768px)').matches) {
      el.scrollTop = el.scrollHeight;
    } else {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'auto' });
    }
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
    [selectedConv, queryClient]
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

  const attachMut = useMutation({
    mutationFn: (fd) => api('/admin/attendance/manual', { method: 'POST', body: fd }),
    meta: { invalidates: [['admin', 'dashboard'], ['admin', 'rekap']] },
    onSuccess: () => {
      setAttachModal(null);
      setAttachForm({ shift_id: '', status: 'Izin', catatan: '' });
      setAttachError('');
      showToast('Lampiran berhasil dicatat sebagai absen manual');
    },
    onError: (err) => setAttachError(err?.message || 'Gagal mencatat absen manual'),
  });

  const openAttachModal = useCallback(
    (m) => {
      const defaultShift = selectedConv?.shift_default_id || shifts[0]?.id || '';
      setAttachForm({
        shift_id: String(defaultShift),
        status: isImageAttachment(m) ? 'Sakit' : 'Izin',
        catatan: m.isi || '',
      });
      setAttachError('');
      setAttachModal({
        lampiran_path: m.lampiran_path,
        lampiran_nama: m.lampiran_nama,
      });
    },
    [selectedConv?.shift_default_id, shifts]
  );

  const handleAttachSubmit = useCallback(
    (e) => {
      e.preventDefault();
      if (attachMut.isPending) return;
      if (!attachForm.shift_id) {
        setAttachError('Shift wajib dipilih');
        return;
      }
      if (!attachForm.catatan.trim()) {
        setAttachError('Catatan alasan wajib diisi');
        return;
      }
      const fd = new FormData();
      fd.append('user_id', String(selectedConv.user_id));
      fd.append('shift_id', String(attachForm.shift_id));
      fd.append('status', attachForm.status);
      fd.append('catatan', attachForm.catatan.trim());
      if (attachModal?.lampiran_path) {
        fd.append('lampiran_path', attachModal.lampiran_path);
      }
      attachMut.mutate(fd);
    },
    [attachMut, attachForm, attachModal, selectedConv]
  );

  // Group messages by day for the date dividers
  const stream = useMemo(() => {
    const items = [];
    let lastDay = '';
    messages.forEach((m) => {
      const dayKey = m.dibuat_pada ? new Date(m.dibuat_pada).toDateString() : '';
      if (dayKey && dayKey !== lastDay) {
        lastDay = dayKey;
        items.push({ kind: 'day', key: `day-${dayKey}`, label: formatDayLabel(m.dibuat_pada) });
      }
      items.push({ kind: 'msg', key: `msg-${m.id}`, msg: m });
    });
    return items;
  }, [messages]);

  const selectedTone = useMemo(() => {
    if (!selectedConv) return AVATAR_TONES[0];
    const idx = conversations.findIndex((c) => c.id === selectedConv.id);
    return AVATAR_TONES[(idx < 0 ? 0 : idx) % AVATAR_TONES.length];
  }, [conversations, selectedConv]);

  const [attachDateLabel] = useState(() =>
    new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date())
  );

  if (loadingConvs) return <TableSkeleton rows={6} />;

  return (
    <div className="w-full flex-1 md:min-h-0 bg-transparent md:bg-surface rounded-none md:rounded-2xl border-0 md:border md:border-border shadow-none md:shadow-(--shadow-card) flex flex-col md:flex-row md:overflow-hidden">
      {/* PANEL KIRI — DAFTAR PERCAKAPAN */}
      <section
        className={`w-full md:w-[350px] lg:w-[360px] flex-1 min-h-0 min-w-0 md:flex-none flex-col bg-transparent md:bg-surface md:border-r md:border-border ${
          selectedConv ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="pb-3 md:p-5 md:border-b md:border-border/80 flex flex-col gap-3 md:gap-3.5 bg-transparent md:bg-surface flex-shrink-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-[22px] md:text-[20px] text-ink font-extrabold tracking-tight">
              Percakapan
            </h2>
          </div>
          <div className="relative w-full">
            <Search className="w-[19px] h-[19px] absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama"
              className="w-full h-12 md:h-[44px] pl-10 md:pl-10 pr-4 bg-surface rounded-full md:rounded-2xl border-2 border-border text-ink placeholder:text-ink-muted font-body text-[15px] md:text-[14px] font-medium focus:outline-none focus:border-ink transition-colors shadow-[0_1px_2px_rgba(14,26,68,0.05)]"
            />
          </div>
        </div>

        <div
          ref={convListRef}
          data-lenis-prevent
          className="flex-1 min-h-0 overflow-visible md:overflow-y-auto md:overflow-x-hidden no-scrollbar space-y-1.5 md:space-y-0 md:divide-y md:divide-border/60"
        >
          {conversations.length === 0 ? (
            <div className="px-6 py-10 text-center flex flex-col items-center gap-2">
              <div className="w-12 h-12 rounded-full bg-surface-subtle flex items-center justify-center">
                <MessageSquare className="w-5 h-5 text-ink-muted" />
              </div>
              <p className="text-[13px] font-semibold text-ink-muted leading-relaxed">
                {search.trim()
                  ? 'Tidak ada karyawan yang cocok dengan pencarian.'
                  : 'Belum ada percakapan.'}
              </p>
            </div>
          ) : (
            conversations.map((conv, idx) => {
              const isSelected = selectedConv?.id === conv.id;
              const tone = AVATAR_TONES[idx % AVATAR_TONES.length];
              const hasAttachment = Boolean(conv.last_lampiran_nama);
              const attachmentIsImage = (conv.last_lampiran_tipe || '')
                .toLowerCase()
                .startsWith('image/');
              const previewText =
                conv.last_message ||
                (hasAttachment ? conv.last_lampiran_nama : 'Belum ada pesan');
              return (
                <button
                  key={conv.id}
                  data-anim-id={conv.id}
                  type="button"
                  onClick={() => {
                    setActionsOpen(false);
                    setSelectedConv(conv);
                  }}
                  className={`relative w-full p-3.5 md:px-5 md:py-3.5 flex items-center gap-3 md:gap-3.5 text-left transition-all cursor-pointer rounded-2xl md:rounded-none border md:border-0 ${
                    isSelected
                      ? 'bg-sky-tint border-sky md:border-l-[3px] md:border-sky shadow-[0_4px_0_rgba(14,26,68,0.06)] md:shadow-none'
                      : 'bg-surface md:bg-transparent border-border md:border-transparent hover:bg-surface-subtle shadow-[0_4px_0_rgba(14,26,68,0.06)] md:shadow-none'
                  }`}
                >
                  <div className="relative flex-shrink-0">
                    {conv.foto_profil ? (
                      <img
                        src={conv.foto_profil}
                        alt={conv.nama}
                        className="w-12 h-12 md:w-11 md:h-11 rounded-full object-cover border border-white md:border-border shadow-[0_2px_0_rgba(14,26,68,0.12)]"
                      />
                    ) : (
                      <div
                        className={`w-12 h-12 md:w-11 md:h-11 rounded-full font-display text-[15px] flex items-center justify-center font-extrabold border border-white md:border-0 shadow-[0_2px_0_rgba(14,26,68,0.12)] ${tone}`}
                      >
                        {initialsOf(conv.nama)}
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <span className="font-display text-[15px] text-ink font-extrabold truncate">
                        {conv.nama}
                      </span>
                      <span
                        className={`font-body text-[12px] tabular-nums flex-shrink-0 ${
                          conv.unread_count > 0 ? 'text-ink font-bold' : 'text-ink-muted font-semibold'
                        }`}
                      >
                        {formatListTime(conv.terakhir_pesan_pada)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={`font-body text-[13px] truncate leading-tight flex items-center gap-1.5 ${
                          conv.unread_count > 0
                            ? 'text-ink font-bold'
                            : 'text-ink-muted font-medium'
                        }`}
                      >
                        {hasAttachment && (
                          attachmentIsImage ? (
                            <ImageIcon className="w-[15px] h-[15px] text-ink-muted flex-shrink-0" />
                          ) : (
                            <FileText className="w-[15px] h-[15px] text-tomato flex-shrink-0" />
                          )
                        )}
                        <span className="truncate">{previewText}</span>
                      </p>
                      {conv.unread_count > 0 && (
                        <span className="flex-shrink-0 bg-tomato text-ink md:text-white font-display text-[11px] font-extrabold px-1.5 md:px-2 h-5 min-w-5 rounded-full flex items-center justify-center shadow-[0_2px_0_rgba(163,32,22,0.35)] tabular-nums">
                          {conv.unread_count}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* PANEL KANAN — PERCAKAPAN AKTIF */}
      <main
        className={`flex-1 min-w-0 min-h-0 bg-transparent md:bg-surface flex-col ${
          selectedConv ? 'flex' : 'hidden md:flex'
        }`}
      >
        {!selectedConv ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-paper/40">
            <div className="w-24 h-24 rounded-full bg-surface-tint border border-border flex items-center justify-center mb-5 shadow-[0_2px_0_rgba(14,26,68,0.06)]">
              <MessageSquare className="w-11 h-11 text-ink" strokeWidth={1.6} />
            </div>
            <h2 className="font-display text-[22px] font-extrabold text-ink tracking-tight mb-2">
              Pilih percakapan
            </h2>
            <p className="font-body text-[15px] text-ink-muted font-medium max-w-sm leading-relaxed">
              Pilih karyawan di sebelah kiri untuk melihat dan membalas pesannya.
            </p>
          </div>
        ) : (
          <>
            {/* Header percakapan aktif (sticky) */}
            <header className="sticky top-14 md:top-0 z-20 flex-shrink-0 bg-paper/95 md:bg-surface backdrop-blur-md border-b border-border px-4 md:px-4 lg:px-8 py-2.5 md:py-2 md:min-h-[76px] flex items-center justify-between gap-3 shadow-[0_4px_12px_rgba(14,26,68,0.05)] md:shadow-none">
              <div className="flex items-center gap-2 md:gap-3 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => {
                    setActionsOpen(false);
                    setSelectedConv(null);
                    window.scrollTo({ top: 0, behavior: 'auto' });
                  }}
                  aria-label="Kembali ke daftar percakapan"
                  className="md:hidden w-11 h-11 rounded-full bg-surface border border-border text-ink flex items-center justify-center shadow-[0_4px_0_rgba(14,26,68,0.08)] active:translate-y-0.5 active:shadow-[0_2px_0_rgba(14,26,68,0.08)] transition-all flex-shrink-0 cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                {selectedConv.foto_profil ? (
                  <img
                    src={selectedConv.foto_profil}
                    alt={selectedConv.nama}
                    className="w-10 h-10 md:w-11 md:h-11 rounded-full object-cover border border-border flex-shrink-0 shadow-[0_2px_0_rgba(14,26,68,0.18)]"
                  />
                ) : (
                  <div
                    className={`flex w-10 h-10 md:w-11 md:h-11 rounded-full font-display text-[15px] md:text-[16px] items-center justify-center font-extrabold shadow-[0_2px_0_rgba(14,26,68,0.18)] flex-shrink-0 ${selectedTone}`}
                  >
                    {initialsOf(selectedConv.nama)}
                  </div>
                )}
                <div className="flex flex-col min-w-0">
                  <h2 className="font-display text-[16px] md:text-[17px] text-ink font-extrabold truncate leading-tight tracking-tight">
                    {selectedConv.nama}
                    {selectedConv.jabatan && (
                      <span className="hidden md:inline font-body text-[14px] text-ink-muted font-medium ml-1.5">
                        • {selectedConv.jabatan}
                      </span>
                    )}
                  </h2>
                  {selectedConv.jabatan ? (
                    <p className="md:hidden font-body text-[12px] text-ink-muted font-medium truncate leading-tight mt-0.5">
                      {selectedConv.jabatan}
                    </p>
                  ) : null}
                </div>
              </div>

              {/* Desktop actions */}
              <div className="hidden md:flex items-center gap-2 flex-shrink-0 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => navigate(`/admin/users/${selectedConv.user_id}`)}
                  title="Absen manual"
                  className="h-9 w-9 xl:w-auto px-0 xl:px-3 rounded-full bg-surface border-[1.5px] border-border-strong text-ink font-body text-[13px] font-extrabold flex items-center justify-center xl:justify-start gap-1.5 shadow-[0_3px_0_rgba(14,26,68,0.10)] hover:bg-butter hover:border-ink active:translate-y-0.5 active:shadow-[0_1px_0_rgba(14,26,68,0.10)] transition-all whitespace-nowrap flex-shrink-0 cursor-pointer"
                >
                  <CalendarClock className="w-[17px] h-[17px] text-[#005EB5] flex-shrink-0" />
                  <span className="hidden xl:inline">Absen manual</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/admin/users/${selectedConv.user_id}`)}
                  title="Tukar jadwal"
                  className="h-9 w-9 xl:w-auto px-0 xl:px-3 rounded-full bg-surface border-[1.5px] border-border-strong text-ink font-body text-[13px] font-extrabold flex items-center justify-center xl:justify-start gap-1.5 shadow-[0_3px_0_rgba(14,26,68,0.10)] hover:bg-butter hover:border-ink active:translate-y-0.5 active:shadow-[0_1px_0_rgba(14,26,68,0.10)] transition-all whitespace-nowrap flex-shrink-0 cursor-pointer"
                >
                  <ArrowLeftRight className="w-[17px] h-[17px] text-saffron flex-shrink-0" />
                  <span className="hidden xl:inline">Tukar jadwal</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/admin/users/${selectedConv.user_id}`)}
                  title="Reset password"
                  className="h-9 w-9 xl:w-auto px-0 xl:px-3.5 rounded-full bg-surface border-[1.5px] border-border-strong text-ink font-body text-[13px] font-extrabold flex items-center justify-center xl:justify-start gap-1.5 shadow-[0_3px_0_rgba(14,26,68,0.10)] hover:bg-status-alpha-bg/40 hover:border-tomato hover:text-tomato active:translate-y-0.5 active:shadow-[0_1px_0_rgba(14,26,68,0.10)] transition-all whitespace-nowrap flex-shrink-0 cursor-pointer"
                >
                  <KeyRound className="w-[17px] h-[17px] text-ink-muted flex-shrink-0" />
                  <span className="hidden xl:inline">Reset password</span>
                </button>
              </div>

              {/* Mobile actions menu */}
              <div className="relative md:hidden flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setActionsOpen((v) => !v)}
                  aria-label="Menu opsi karyawan"
                  aria-expanded={actionsOpen}
                  className="w-11 h-11 rounded-full bg-surface border border-border text-ink flex items-center justify-center shadow-[0_4px_0_rgba(14,26,68,0.08)] active:translate-y-0.5 active:shadow-[0_2px_0_rgba(14,26,68,0.08)] transition-all cursor-pointer"
                >
                  <MoreVertical className="w-5 h-5" />
                </button>

                {actionsOpen && (
                  <>
                    <button
                      type="button"
                      aria-label="Tutup menu"
                      onClick={() => setActionsOpen(false)}
                      className="fixed inset-0 z-30 cursor-default"
                    />
                    <div className="absolute right-0 top-[calc(100%+8px)] z-40 w-[228px] bg-surface border border-border rounded-2xl shadow-[0_12px_28px_-12px_rgba(14,26,68,0.3)] p-1.5 flex flex-col gap-0.5">
                      {[
                        { icon: CalendarClock, label: 'Absen manual', tone: 'text-[#005EB5]' },
                        { icon: ArrowLeftRight, label: 'Tukar jadwal', tone: 'text-saffron' },
                        { icon: KeyRound, label: 'Reset password', tone: 'text-ink-muted' },
                      ].map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => {
                            setActionsOpen(false);
                            navigate(`/admin/users/${selectedConv.user_id}`);
                          }}
                          className="w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-left font-body text-[14px] font-bold text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
                        >
                          <item.icon className={`w-[18px] h-[18px] flex-shrink-0 ${item.tone}`} />
                          <span>{item.label}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </header>

            {/* Area pesan */}
            <div
              ref={msgListRef}
              data-lenis-prevent
              className="flex-1 md:min-h-0 md:overflow-y-auto md:overflow-x-hidden no-scrollbar px-4 pt-3 pb-6 md:px-4 md:py-6 sm:px-6 lg:px-8 flex flex-col gap-4 md:gap-6 bg-transparent md:bg-paper/40"
            >
              {loadingMsgs ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin text-ink-muted" />
                </div>
              ) : messages.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-2 text-center py-10">
                  <div className="w-14 h-14 rounded-full bg-surface border border-border flex items-center justify-center shadow-[0_2px_0_rgba(14,26,68,0.06)]">
                    <MessageSquare className="w-6 h-6 text-ink-muted" />
                  </div>
                  <p className="font-body text-[14px] font-semibold text-ink-muted">
                    Belum ada pesan dalam percakapan ini.
                  </p>
                </div>
              ) : (
                stream.map((item) => {
                  if (item.kind === 'day') {
                    return (
                      <div key={item.key} className="flex items-center justify-center my-1">
                        <div className="bg-surface md:bg-surface px-3 md:px-4 py-1 md:py-1.5 rounded-full border-0 md:border md:border-border shadow-[0_2px_0_rgba(14,26,68,0.06)] flex items-center gap-1.5">
                          <CalendarClock className="w-[14px] h-[14px] md:w-[15px] md:h-[15px] text-ink-muted" />
                          <span className="font-body text-[11px] text-ink-muted uppercase font-extrabold tracking-wider">
                            {item.label}
                          </span>
                        </div>
                      </div>
                    );
                  }

                  const m = item.msg;
                  const isAdmin = m.pengirim_role === 'admin';
                  const time = clockOf(m.dibuat_pada);
                  const hasImage = isImageAttachment(m);

                  if (isAdmin) {
                    return (
                      <div
                        key={item.key}
                        data-anim-id={m.id}
                        className="flex flex-col items-end self-end max-w-[88%] md:max-w-[85%] lg:max-w-[70%]"
                      >
                        <div className="flex flex-col items-end w-full">
                          <span className="font-body text-[13px] md:text-[12px] text-ink font-bold md:text-ink-soft md:font-extrabold mb-1 mr-1 md:mr-2 flex items-center gap-1">
                            {m.pengirim_nama || 'Admin'}
                          </span>
                          <div className="bg-surface text-ink border border-border md:bg-ink md:text-surface md:border-0 rounded-2xl rounded-br-[6px] p-3 md:p-4 shadow-[0_4px_0_rgba(14,26,68,0.06)] md:shadow-[0_5px_0_rgba(14,26,68,0.24)] flex flex-col gap-2.5 md:gap-3 max-w-full">
                            {m.lampiran && (
                              <a
                                href={m.lampiran}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center gap-3 p-3 bg-surface-subtle md:bg-ink-soft/40 border border-border md:border-mist/25 rounded-xl hover:bg-surface-tint md:hover:bg-ink-soft transition-all cursor-pointer"
                              >
                                <div className="w-10 h-10 rounded-xl bg-tomato/10 text-tomato border border-tomato/25 md:bg-butter/15 md:border-butter/40 md:text-butter flex items-center justify-center flex-shrink-0">
                                  <FileText className="w-6 h-6" />
                                </div>
                                <div className="flex flex-col min-w-0 leading-tight">
                                  <span className="font-display text-[14px] font-bold truncate">
                                    {m.lampiran_nama || 'Lampiran'}
                                  </span>
                                  <span className="font-body text-[12px] text-ink-muted md:text-mist font-medium truncate">
                                    {[formatSize(m.lampiran_ukuran), typeLabel(m.lampiran_tipe, m.lampiran_nama)]
                                      .filter(Boolean)
                                      .join(' • ')}
                                  </span>
                                </div>
                              </a>
                            )}
                            {m.isi && (
                              <p className="font-body text-[15px] text-ink md:text-surface font-medium leading-relaxed whitespace-pre-wrap break-words">
                                {m.isi}
                              </p>
                            )}
                            <div className="hidden md:flex items-center justify-end gap-1 text-mist text-[12px] font-semibold pt-0.5">
                              <span className="tabular-nums font-bold">{time}</span>
                              <span>•</span>
                              <span>{m.dibaca_pada ? 'Terbaca' : 'Terkirim'}</span>
                              {m.dibaca_pada ? (
                                <CheckCheck className="w-[15px] h-[15px] text-mist font-bold" />
                              ) : (
                                <Check className="w-[15px] h-[15px] text-mist" />
                              )}
                            </div>
                          </div>
                          {/* Mobile metadata (outside bubble, per Stitch ref) */}
                          <div className="flex md:hidden items-center gap-1 mt-1.5 pr-1 text-ink-muted text-[12px] font-medium">
                            <span className="tabular-nums">{time}</span>
                            <span>•</span>
                            <span>{m.dibaca_pada ? 'Terbaca' : 'Terkirim'}</span>
                            {m.dibaca_pada ? (
                              <CheckCheck className="w-[15px] h-[15px] text-[#005EB5]" />
                            ) : (
                              <Check className="w-[15px] h-[15px] text-ink-muted" />
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={item.key}
                      data-anim-id={m.id}
                      className="flex flex-col items-start self-start max-w-[86%] md:max-w-[85%] lg:max-w-[70%]"
                    >
                      <div className="flex items-end gap-2.5 min-w-0 w-full">
                        <div className="hidden md:flex w-8 h-8 rounded-full bg-[#005EB5] text-white font-display text-[11px] items-center justify-center font-extrabold flex-shrink-0 shadow-[0_2px_0_rgba(14,26,68,0.18)] mb-1">
                          {initialsOf(m.pengirim_nama || selectedConv.nama)}
                        </div>
                        <div className="flex flex-col min-w-0 flex-1 md:flex-none">
                          <div className="bg-surface rounded-2xl rounded-bl-[6px] border border-border p-2.5 md:p-3.5 shadow-[0_6px_0_rgba(14,26,68,0.07)] md:shadow-[0_4px_0_rgba(14,26,68,0.06)] flex flex-col gap-2 md:gap-3 max-w-full md:max-w-[420px]">
                            {hasImage && (
                              <a
                                href={m.lampiran}
                                target="_blank"
                                rel="noreferrer"
                                className="block rounded-xl overflow-hidden bg-surface-subtle border border-border"
                              >
                                <div className="relative w-full aspect-[4/3] max-h-[220px] md:max-h-[260px] overflow-hidden bg-surface-subtle">
                                  <img
                                    src={m.lampiran}
                                    alt={m.lampiran_nama || 'Lampiran gambar'}
                                    className="w-full h-full object-cover object-top transition-transform duration-300 hover:scale-105"
                                  />
                                  <div className="absolute bottom-2 left-2 md:bottom-auto md:top-2 px-2.5 py-1 rounded-full bg-ink/85 text-white backdrop-blur-sm font-body text-[12px] md:text-[11px] font-medium md:font-extrabold flex items-center gap-1.5 shadow-sm max-w-[85%]">
                                    <ImageIcon className="w-[14px] h-[14px] text-butter flex-shrink-0" />
                                    <span className="truncate">{m.lampiran_nama || 'gambar.jpg'}</span>
                                  </div>
                                </div>
                              </a>
                            )}

                            {m.lampiran && !hasImage && (
                              <a
                                href={m.lampiran}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center justify-between gap-2.5 md:gap-3 p-2.5 md:p-3 bg-surface-subtle border border-border rounded-xl hover:bg-surface-tint transition-all cursor-pointer shadow-sm md:shadow-[0_1px_2px_rgba(14,26,68,0.05)] group/file"
                              >
                                <div className="flex items-center gap-2.5 md:gap-3 min-w-0">
                                  <div className="w-10 h-10 rounded-lg md:rounded-xl bg-tomato/10 md:bg-tomato/10 border border-tomato/25 md:border-tomato/30 text-tomato flex items-center justify-center flex-shrink-0 shadow-sm md:shadow-none">
                                    <FileText className="w-[22px] h-[22px] md:w-6 md:h-6" />
                                  </div>
                                  <div className="flex flex-col min-w-0 leading-tight">
                                    <span className="font-body text-[15px] md:font-display md:text-[14px] text-ink font-bold truncate group-hover/file:text-[#005EB5] transition-colors">
                                      {m.lampiran_nama || 'Lampiran'}
                                    </span>
                                    <span className="font-body text-[12px] text-ink-muted font-medium truncate mt-0.5">
                                      {[formatSize(m.lampiran_ukuran), typeLabel(m.lampiran_tipe, m.lampiran_nama)]
                                        .filter(Boolean)
                                        .join(' • ')}
                                    </span>
                                  </div>
                                </div>
                                <span className="w-9 h-9 rounded-full bg-surface border-0 md:border md:border-border text-ink flex items-center justify-center group-hover/file:bg-butter group-hover/file:border-ink transition-all shadow-[0_2px_0_rgba(14,26,68,0.08)] md:shadow-[0_3px_0_rgba(14,26,68,0.10)] flex-shrink-0">
                                  <Download className="w-[18px] h-[18px] md:w-[19px] md:h-[19px]" />
                                </span>
                              </a>
                            )}

                            {m.isi && (
                              <p className="font-body text-[15px] text-ink font-medium leading-relaxed whitespace-pre-wrap break-words px-0.5 md:px-0">
                                {m.isi}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center justify-start md:justify-end gap-1 text-ink-muted text-[12px] font-medium md:font-semibold mt-1.5 pl-1 md:pr-1 md:pl-0">
                            <span className="tabular-nums md:font-bold">{time}</span>
                          </div>
                        </div>
                      </div>

                      {m.lampiran && m.lampiran_path && (
                        <div className="mt-1.5 pl-1 md:ml-10 md:mt-2 flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => openAttachModal(m)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-status-izin-bg md:bg-surface-tint border-0 md:border md:border-border text-status-izin-text md:text-ink hover:bg-butter hover:border-ink font-body text-[13px] font-bold shadow-[0_3px_0_rgba(28,78,158,0.14)] md:shadow-[0_3px_0_rgba(14,26,68,0.10)] active:translate-y-0.5 transition-all cursor-pointer"
                          >
                            <Paperclip className="w-[15px] h-[15px] md:w-4 md:h-4 text-status-izin-text md:text-sky" />
                            <span>Gunakan sebagai lampiran absen</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
              <div />
            </div>

            {/* Composer */}
            {errorMsg && (
              <div className="px-4 sm:px-6 lg:px-8 py-2 bg-status-alpha-bg text-status-alpha-text text-[12px] font-bold border-t border-tomato/20">
                {errorMsg}
              </div>
            )}
            <footer className="sticky bottom-0 z-20 px-3 py-2 md:p-4 lg:px-8 bg-surface md:border-t md:border-border flex-shrink-0 shadow-[0_-4px_16px_rgba(14,26,68,0.06)] md:shadow-none pb-[max(0.5rem,env(safe-area-inset-bottom))] md:pb-4">
              <form
                onSubmit={handleSendText}
                className="flex items-center gap-1.5 md:gap-2 bg-transparent md:bg-surface-subtle border-0 md:border md:border-border rounded-full md:p-1.5 md:pl-2 md:pr-1.5 md:shadow-inner"
              >
                <div className="flex items-center gap-1 md:gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    title="Lampirkan file"
                    aria-label="Lampirkan file"
                    className="w-10 h-10 md:w-9 md:h-9 rounded-full bg-transparent md:bg-surface border-0 md:border md:border-border text-ink-muted md:text-ink hover:text-ink md:hover:bg-butter transition-all flex items-center justify-center md:shadow-[0_3px_0_rgba(14,26,68,0.10)] md:active:translate-y-0.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {uploading ? (
                      <Loader2 className="w-[22px] h-[22px] md:w-[18px] md:h-[18px] animate-spin" />
                    ) : (
                      <Paperclip className="w-[22px] h-[22px] md:w-[18px] md:h-[18px]" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    disabled={uploading}
                    title="Kirim foto"
                    aria-label="Kirim foto"
                    className="w-10 h-10 md:w-9 md:h-9 rounded-full bg-transparent md:bg-surface border-0 md:border md:border-border text-ink-muted md:text-ink hover:text-ink md:hover:bg-butter transition-all flex items-center justify-center md:shadow-[0_3px_0_rgba(14,26,68,0.10)] md:active:translate-y-0.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <Camera className="w-[22px] h-[22px] md:w-[18px] md:h-[18px]" />
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    disabled={uploading}
                    onChange={handleFileUpload}
                  />
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    disabled={uploading}
                    onChange={handleFileUpload}
                  />
                </div>

                <div className="flex-1 relative min-w-0">
                  <input
                    type="text"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder={`Tulis pesan untuk ${selectedConv.nama}...`}
                    className="w-full h-11 md:h-[40px] bg-paper md:bg-surface rounded-full border-0 md:border md:border-border px-4 py-2 text-ink placeholder:text-ink-muted font-body text-[14px] md:text-[14px] font-medium focus:outline-none focus:bg-surface md:focus:border-ink shadow-inner md:shadow-[0_1px_2px_rgba(14,26,68,0.05)] transition-colors"
                  />
                </div>

                <button
                  type="submit"
                  disabled={sending || !text.trim()}
                  title="Kirim Pesan"
                  aria-label="Kirim pesan"
                  className="w-11 h-11 md:w-10 md:h-10 rounded-full bg-ink text-butter flex items-center justify-center flex-shrink-0 shadow-[0_4px_0_rgba(14,26,68,0.22)] hover:bg-ink-soft active:translate-y-0.5 md:active:translate-y-1 active:shadow-[0_2px_0_rgba(14,26,68,0.22)] md:active:shadow-[0_1px_0_rgba(14,26,68,0.22)] transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed disabled:active:translate-y-0"
                >
                  {sending ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <SendHorizontal className="w-[20px] h-[20px] md:w-[18px] md:h-[18px]" />
                  )}
                </button>
              </form>
            </footer>
          </>
        )}
      </main>

      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-[60] px-5 py-3 rounded-full bg-ink text-white text-sm font-bold shadow-(--shadow-btn) no-print">
          {toastMsg}
        </div>
      )}

      {/* Modal: jadikan lampiran chat sebagai lampiran absen manual */}
      {attachModal && selectedConv && (
        <div
          data-lenis-prevent
          onWheel={(e) => e.stopPropagation()}
          className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6 overflow-y-auto overscroll-contain no-scrollbar"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Gunakan sebagai lampiran absen"
            data-lenis-prevent
            onWheel={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            className="bg-surface rounded-[28px] max-w-[520px] w-full p-6 sm:p-7 shadow-[0_24px_48px_-24px_rgba(14,26,68,0.35)] border border-border max-h-[calc(100vh-48px)] overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <h3 className="font-display font-extrabold text-[22px] text-ink leading-tight">
                  Catat sebagai absen manual
                </h3>
                <p className="text-sm font-medium text-ink-muted mt-1">
                  Lampiran dari chat dipakai sebagai bukti absen karyawan ini.
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup modal"
                onClick={() => setAttachModal(null)}
                className="w-9 h-9 rounded-full flex items-center justify-center bg-surface border-[1.5px] border-border text-ink hover:bg-surface-subtle shadow-[0_2px_0_rgba(14,26,68,0.06)] shrink-0 transition-colors cursor-pointer"
              >
                <X className="w-[18px] h-[18px]" />
              </button>
            </div>

            {attachError && (
              <div className="mb-4 p-3 rounded-2xl bg-status-alpha-bg text-status-alpha-text text-xs font-bold">
                {attachError}
              </div>
            )}

            <form onSubmit={handleAttachSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-extrabold text-ink">Karyawan</label>
                <div className="bg-paper border border-border rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-surface-subtle text-ink font-display font-extrabold text-xs flex items-center justify-center shrink-0">
                      {initialsOf(selectedConv.nama)}
                    </div>
                    <span className="text-sm font-bold text-ink truncate">
                      {selectedConv.nama}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface border border-border text-xs font-semibold text-ink-muted shrink-0">
                    <Lock className="w-3 h-3" />
                    <span>(Hanya baca)</span>
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-extrabold text-ink">Tanggal</label>
                <div className="bg-surface border border-border rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5 text-sm font-semibold text-ink">
                  <Calendar className="w-4 h-4 text-ink-muted shrink-0" />
                  <span>{attachDateLabel}</span>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-extrabold text-ink">Lampiran chat</label>
                <div className="rounded-2xl border border-border bg-surface-subtle/60 px-3.5 py-2.5 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-sky-tint text-sky flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-ink truncate">
                      {attachModal.lampiran_nama || 'Lampiran'}
                    </div>
                    <div className="text-[11px] font-mono text-ink-muted truncate">
                      Dari percakapan {selectedConv.nama}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="attach-shift" className="text-sm font-extrabold text-ink">
                  Shift
                </label>
                <div className="relative">
                  <Clock className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    id="attach-shift"
                    value={attachForm.shift_id}
                    onChange={(e) => setAttachForm((s) => ({ ...s, shift_id: e.target.value }))}
                    className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-border bg-surface text-sm font-semibold text-ink focus:outline-none focus:border-ink appearance-none cursor-pointer"
                  >
                    <option value="">Pilih shift</option>
                    {shifts.map((sh) => (
                      <option key={sh.id} value={String(sh.id)}>
                        {sh.nama} ({sh.jam_masuk?.slice(0, 5)} - {sh.jam_pulang?.slice(0, 5)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-extrabold text-ink">Status</label>
                <div className="p-1 rounded-full bg-surface-subtle border border-border grid grid-cols-2 gap-1">
                  {[
                    { value: 'Izin', dot: 'bg-sky' },
                    { value: 'Sakit', dot: 'bg-lilac' },
                  ].map((opt) => {
                    const active = attachForm.status === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setAttachForm((s) => ({ ...s, status: opt.value }))}
                        className={`py-2.5 px-3 rounded-full text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                          active
                            ? 'bg-ink text-white shadow-[0_2px_0_rgba(14,26,68,0.2)]'
                            : 'text-ink-soft hover:text-ink'
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${opt.dot}`} />
                        <span>{opt.value}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="attach-notes" className="text-sm font-extrabold text-ink">
                    Catatan alasan *
                  </label>
                  <span className="text-xs font-semibold text-ink-muted">* Wajib diisi</span>
                </div>
                <textarea
                  id="attach-notes"
                  rows={3}
                  value={attachForm.catatan}
                  onChange={(e) => setAttachForm((s) => ({ ...s, catatan: e.target.value }))}
                  placeholder="Contoh: Demam, sudah mengirim surat dokter lewat chat."
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-border text-sm font-medium text-ink placeholder:text-ink-muted/70 focus:outline-none focus:border-ink"
                />
              </div>

              <div className="rounded-2xl bg-surface-tint border border-border-strong p-3.5 flex items-start gap-2.5">
                <Info className="w-4 h-4 text-status-izin-text shrink-0 mt-0.5" />
                <p className="text-[12px] font-medium text-status-izin-text leading-relaxed">
                  Lampiran yang sama akan tersimpan pada record absensi tanpa mengunggah ulang.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAttachModal(null)}
                  className="px-5 py-2.5 rounded-full bg-surface border-[1.5px] border-border-strong text-ink text-sm font-extrabold shadow-[0_3px_0_rgba(14,26,68,0.10)] hover:bg-surface-subtle active:translate-y-0.5 transition-all cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={attachMut.isPending}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-ink text-white text-sm font-extrabold shadow-(--shadow-btn) hover:bg-ink-soft active:translate-y-1 transition-all cursor-pointer"
                >
                  {attachMut.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  <span>Simpan absen</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
