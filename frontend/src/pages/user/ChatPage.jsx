import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCheck,
  ChevronLeft,
  Clock,
  Download,
  FileText,
  Image as ImageIcon,
  MessageSquare,
  Paperclip,
  SendHorizontal,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { api, API_BASE_URL } from '../../lib/api';
import { getSocket } from '../../lib/socket';
import { formatClock, formatDayDivider, formatFileSize } from '../../lib/format';
import { useRowAnimation } from '../../hooks/useRowAnimation';
import { AnimatedHeading } from '../../components/AnimatedHeading';
import { ChatSkeleton } from '../../components/SkeletonLoader';

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
];

const ACK_TIMEOUT_MS = 15000;
const MAX_SEND_ATTEMPTS = 4;
const RETRY_DELAYS = [2000, 5000, 10000];
const OUTBOX_KEY_PREFIX = 'absensi.userChat.outbox.v1';
const OUTBOX_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const OUTBOX_MAX = 50;

function getOutboxKey() {
  if (typeof window === 'undefined') return null;
  try {
    const rawUser = window.localStorage.getItem('user');
    const parsed = rawUser ? JSON.parse(rawUser) : null;
    return parsed?.id ? `${OUTBOX_KEY_PREFIX}:${parsed.id}` : null;
  } catch {
    return null;
  }
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Identitas query harus stabil: array baru tiap render memicu effect berulang.
const CHAT_QUERY_KEY = ['user', 'chat', 'messages'];
const UNREAD_QUERY_KEY = ['user', 'chat', 'unread'];

/**
 * Kirim pesan lewat event khusus halaman user (user:message:send).
 * Identitas pengirim ditentukan server: selalu 'user' pada percakapan ini.
 */
function emitUserMessage(socket, payload) {
  return new Promise((resolve, reject) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      reject(new Error('Koneksi terputus'));
      return;
    }
    if (!socket.connected) {
      reject(new Error('Tidak ada koneksi ke server'));
      return;
    }

    let settled = false;
    const onDisconnect = () => finish(reject, new Error('Koneksi terputus'));
    const onOffline = () => finish(reject, new Error('Koneksi terputus'));
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      socket.off('disconnect', onDisconnect);
      window.removeEventListener('offline', onOffline);
      fn(value);
    };

    socket.once('disconnect', onDisconnect);
    window.addEventListener('offline', onOffline);
    socket.timeout(ACK_TIMEOUT_MS).emit('user:message:send', payload, (timeoutError, ack) => {
      if (timeoutError) {
        finish(reject, new Error('Server tidak merespons'));
        return;
      }
      if (ack?.error) {
        const error = new Error(ack.error);
        error.permanent = true;
        finish(reject, error);
        return;
      }
      finish(resolve, ack || {});
    });
  });
}

function readOutbox() {
  const key = getOutboxKey();
  if (!key) return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return parsed
      .filter((m) => {
        if (!m || typeof m !== 'object') return false;
        if (!m.client_id) return false;
        const created = new Date(m.dibuat_pada || 0).getTime();
        return Number.isFinite(created) && now - created < OUTBOX_TTL_MS;
      })
      .map((m) =>
        m.status === 'sent'
          ? null
          : { ...m, status: 'failed', pending: false, error: m.error || 'Koneksi terputus' }
      )
      .filter(Boolean)
      .slice(-OUTBOX_MAX);
  } catch {
    return [];
  }
}

function writeOutbox(entries) {
  const key = getOutboxKey();
  if (!key) return;
  try {
    const persistable = entries
      .filter((m) => m && m.client_id && m.status !== 'sent')
      .slice(-OUTBOX_MAX);
    if (!persistable.length) {
      window.localStorage.removeItem(key);
      return;
    }
    window.localStorage.setItem(key, JSON.stringify(persistable));
  } catch {
    // localStorage penuh / diblokir: outbox tetap jalan di memori.
  }
}

const isImage = (tipe) => (tipe || '').toLowerCase().startsWith('image/');

function messageKeyOf(m) {
  if (!m) return '';
  if (m.client_id) return `c-${m.client_id}`;
  if (m.id !== undefined && m.id !== null) return `m-${m.id}`;
  return '';
}

function StatusTanda({ status, dibacaPada, error, onRetry }) {
  if (status === 'sending' || status === 'retrying') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink-muted">
        <Clock className="w-3 h-3" aria-hidden="true" />
        {status === 'retrying' ? 'Mengirim ulang...' : 'Mengirim...'}
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <button
        type="button"
        onClick={onRetry}
        title={error || 'Gagal terkirim'}
        className="inline-flex items-center gap-1 text-[11px] font-extrabold text-status-alpha-text hover:underline cursor-pointer"
      >
        <AlertCircle className="w-3 h-3" aria-hidden="true" />
        Gagal terkirim &middot; Kirim ulang
      </button>
    );
  }
  if (dibacaPada) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink-muted">
        <span>Dibaca</span>
        <CheckCheck className="w-3.5 h-3.5 text-sky" aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink-muted">
      <span>Terkirim</span>
      <Check className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
    </span>
  );
}

function ChatContent() {
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();

  const [text, setText] = useState(() => location.state?.draft || '');
  const { isAdmin } = useOutletContext() || {};
  const [outbox, setOutbox] = useState(readOutbox);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [pendingFile, setPendingFile] = useState(null);
  const [uploadedAttachment, setUploadedAttachment] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [lightbox, setLightbox] = useState(null);
  const [loadingOlder, setLoadingOlder] = useState(false);

  // PRD 3 & 6: admin memakai halaman Chat Admin sendiri (/admin/chat)
  useEffect(() => {
    if (isAdmin) {
      navigate('/admin/chat', { replace: true });
    }
  }, [isAdmin, navigate]);

  useEffect(() => {
    if (!lightbox) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') setLightbox(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [lightbox]);

  const outboxRef = useRef([]);
  const inflightRef = useRef(new Set());
  const listRef = useRef(null);
  const stickRef = useRef(true);
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const uploadAbortRef = useRef(null);
  const lastIdRef = useRef(0);

  const { data: msgRes, isLoading } = useQuery({
    queryKey: CHAT_QUERY_KEY,
    queryFn: () => api('/chat/messages'),
    // Riwayat dimuat ulang setiap halaman Chat dibuka (PRD 6.3).
    staleTime: 0,
  });

  const conversationId = msgRes?.data?.conversation_id || null;
  const adminIdentity = msgRes?.data?.admin_identity || null;
  const messages = useMemo(() => {
    const raw = msgRes?.data?.messages;
    return Array.isArray(raw) ? raw : [];
  }, [msgRes]);
  const hasMore = Boolean(msgRes?.data?.has_more);

  useEffect(() => {
    outboxRef.current = outbox;
    writeOutbox(outbox);
  }, [outbox]);

  // Draft dari halaman Absensi ("Ada kendala? Hubungi admin") diisi saat mount.
  const draftRef = useRef(location.state?.draft || '');

  useEffect(() => {
    if (!draftRef.current) return;
    draftRef.current = '';
    navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, navigate]);

  // lastId hanya dari pesan yang sudah punya ID resmi.
  useEffect(() => {
    const maxId = messages.reduce((acc, m) => (Number(m.id) > acc ? Number(m.id) : acc), 0);
    if (maxId > lastIdRef.current) lastIdRef.current = maxId;
  }, [messages]);

  const patchOutbox = useCallback((clientId, patch) => {
    setOutbox((prev) => prev.map((m) => (m.client_id === clientId ? { ...m, ...patch } : m)));
  }, []);

  const deliver = useCallback(
    async (entry) => {
      if (inflightRef.current.has(entry.client_id)) return false;
      inflightRef.current.add(entry.client_id);

      const payload = { client_id: entry.client_id, ...entry.payload };

      try {
        for (let attempt = 1; attempt <= MAX_SEND_ATTEMPTS; attempt += 1) {
          patchOutbox(entry.client_id, {
            status: 'sending',
            pending: true,
            attempts: attempt,
            error: null,
          });
          try {
            const socket = getSocket();
            if (!socket) throw new Error('Koneksi realtime belum siap');
            if (!socket.connected) throw new Error('Tidak ada koneksi ke server');
            const ack = await emitUserMessage(socket, payload);
            patchOutbox(entry.client_id, {
              status: 'sent',
              pending: false,
              error: null,
              id: ack?.id,
            });
            queryClient.invalidateQueries({ queryKey: CHAT_QUERY_KEY });
            return true;
          } catch (error) {
            const message = error?.message || 'Gagal mengirim pesan';
            const permanent = Boolean(error?.permanent);
            const offline =
              (typeof navigator !== 'undefined' && navigator.onLine === false) ||
              /koneksi|tidak ada koneksi/i.test(message);
            const last = permanent || offline || attempt >= MAX_SEND_ATTEMPTS;
            if (last) {
              patchOutbox(entry.client_id, { status: 'failed', pending: false, error: message });
              return false;
            }
            patchOutbox(entry.client_id, { status: 'retrying', error: message });
            await wait(RETRY_DELAYS[Math.min(attempt - 1, RETRY_DELAYS.length - 1)]);
          }
        }
        return false;
      } finally {
        inflightRef.current.delete(entry.client_id);
      }
    },
    [patchOutbox, queryClient]
  );

  const retry = useCallback(
    (entry) => {
      if (!entry?.client_id) return;
      if (inflightRef.current.has(entry.client_id)) return;
      if (entry.status === 'sending' || entry.status === 'retrying') return;
      patchOutbox(entry.client_id, { status: 'sending', pending: true, attempts: 0, error: null });
      deliver({ ...entry, status: 'sending' });
    },
    [deliver, patchOutbox]
  );

  const sendMessage = useCallback(
    (payload) => {
      const clientId =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random()}`;

      const entry = {
        id: `pending-${clientId}`,
        client_id: clientId,
        conversation_id: conversationId,
        pengirim_role: 'user',
        isi: payload.isi ?? null,
        lampiran: payload.lampiran ?? null,
        lampiran_url: null,
        lampiran_nama: payload.lampiran_nama ?? null,
        lampiran_tipe: payload.lampiran_tipe ?? null,
        lampiran_ukuran: payload.lampiran_ukuran ?? null,
        dibuat_pada: new Date().toISOString(),
        status: 'sending',
        pending: true,
        error: null,
        payload,
      };

      setOutbox((prev) => [...prev, entry].slice(-OUTBOX_MAX * 2));
      setText('');
      setErrorMsg('');
      deliver(entry);
    },
    [conversationId, deliver]
  );

  const resetUpload = useCallback(() => {
    if (uploadAbortRef.current) {
      uploadAbortRef.current.abort();
      uploadAbortRef.current = null;
    }
    setUploading(false);
    setUploadProgress(0);
    setPendingFile(null);
    setUploadedAttachment(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  }, []);

  const handleSendText = useCallback(
    (event) => {
      event.preventDefault();
      if (uploading) return;
      const trimmed = text.trim();
      if (uploadedAttachment) {
        sendMessage({
          isi: trimmed || null,
          lampiran: uploadedAttachment.path,
          lampiran_nama: uploadedAttachment.nama,
          lampiran_tipe: uploadedAttachment.tipe,
          lampiran_ukuran: uploadedAttachment.ukuran,
        });
        resetUpload();
        return;
      }
      if (!trimmed) return;
      sendMessage({ isi: trimmed });
    },
    [text, uploading, uploadedAttachment, sendMessage, resetUpload]
  );

  const handleFilePicked = useCallback((event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setErrorMsg('');

    if (file.size > MAX_ATTACHMENT_BYTES) {
      setErrorMsg(
        `Ukuran file ${formatFileSize(file.size)} melebihi batas 10 MB. Pilih file yang lebih kecil.`
      );
      event.target.value = '';
      return;
    }
    if (file.type && !ALLOWED_TYPES.includes(file.type)) {
      setErrorMsg(
        'Jenis file tidak didukung. Gunakan gambar (jpg/png/webp) atau dokumen (pdf, doc, docx, xls, xlsx, ppt, pptx, txt, csv).'
      );
      event.target.value = '';
      return;
    }

    setPendingFile(file);
    setUploadedAttachment(null);
    setUploadProgress(0);
  }, []);

  const handleUpload = useCallback(async () => {
    if (!pendingFile || uploading) return;
    setUploading(true);
    setErrorMsg('');
    setUploadProgress(0);

    const controller = new AbortController();
    uploadAbortRef.current = controller;

    try {
      const token = localStorage.getItem('token');
      const body = new FormData();
      body.append('file', pendingFile);

      // XHR dipakai agar progres unggah bisa ditampilkan.
      const response = await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `${API_BASE_URL}/chat/upload`);
        if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        xhr.upload.onprogress = (evt) => {
          if (evt.lengthComputable) {
            setUploadProgress(Math.round((evt.loaded / evt.total) * 100));
          }
        };
        xhr.onload = () => {
          let json = null;
          try {
            json = JSON.parse(xhr.responseText);
          } catch {
            json = null;
          }
          if (xhr.status >= 200 && xhr.status < 300) resolve(json);
          else {
            if (xhr.status === 401) {
              import('../../lib/api').then((m) => m.triggerUnauthorized?.()).catch(() => {});
            }
            reject(new Error(json?.message || 'Gagal mengunggah lampiran'));
          }
        };
        xhr.onerror = () => reject(new Error('Koneksi terputus saat mengunggah'));
        xhr.onabort = () => reject(new Error('Unggahan dibatalkan'));
        controller.signal.addEventListener('abort', () => xhr.abort());
        xhr.send(body);
      });

      const data = response?.data || {};
      setUploadedAttachment({
        path: data.path,
        nama: data.nama || pendingFile.name,
        tipe: data.tipe || pendingFile.type,
        ukuran: data.ukuran || pendingFile.size,
      });
      setUploadProgress(100);
    } catch (error) {
      // Dibatalkan pengguna bukan kegagalan: jangan tampilkan alert merah.
      if (!controller.signal.aborted) {
        setErrorMsg(error?.message || 'Gagal mengunggah lampiran');
        setPendingFile(null);
      }
    } finally {
      if (uploadAbortRef.current === controller) {
        uploadAbortRef.current = null;
        setUploading(false);
      }
    }
  }, [pendingFile, uploading]);

  const handleSendAttachment = useCallback(() => {
    if (!uploadedAttachment) return;
    sendMessage({
      isi: text.trim() || null,
      lampiran: uploadedAttachment.path,
      lampiran_nama: uploadedAttachment.nama,
      lampiran_tipe: uploadedAttachment.tipe,
      lampiran_ukuran: uploadedAttachment.ukuran,
    });
    resetUpload();
  }, [uploadedAttachment, text, sendMessage, resetUpload]);

  // Pesan server + entri outbox yang belum ada di server.
  const visibleMessages = useMemo(() => {
    if (!outbox.length) return messages;
    const serverIds = new Set(messages.map((m) => m.client_id).filter(Boolean));
    const pendingOnly = outbox.filter((m) => !serverIds.has(m.client_id));
    return pendingOnly.length ? [...messages, ...pendingOnly] : messages;
  }, [messages, outbox]);

  const stream = useMemo(() => {
    const items = [];
    let lastDay = '';
    visibleMessages.forEach((m) => {
      const dayKey = m.dibuat_pada
        ? new Date(String(m.dibuat_pada).replace(' ', 'T')).toDateString()
        : '';
      if (dayKey && dayKey !== lastDay) {
        lastDay = dayKey;
        items.push({ kind: 'day', key: `day-${dayKey}`, label: formatDayDivider(m.dibuat_pada) });
      }
      items.push({ kind: 'msg', key: `msg-${messageKeyOf(m)}`, msg: m });
    });
    return items;
  }, [visibleMessages]);

  const pinToBottom = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      if (stickRef.current) el.scrollTop = el.scrollHeight;
    });
  }, []);

  useRowAnimation(listRef, {
    selector: '[data-anim-id]',
    direction: 'right',
    deps: [visibleMessages],
    resetKey: conversationId || '',
    enabled: !isLoading,
    duration: 0.4,
    stagger: 0.04,
    ease: 'power2.out',
  });

  const handleScroll = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickRef.current = distance < 64;
  }, []);

  // Tandai sudah dibaca + reset badge saat halaman dibuka.
  useEffect(() => {
    const socket = getSocket();
    if (socket) socket.emit('user:message:read');
    queryClient.setQueryData(UNREAD_QUERY_KEY, (old) => ({
      ...(old || { status: 'success' }),
      data: { ...(old?.data || {}), unread: 0 },
    }));
  }, [queryClient]);

  useEffect(() => {
    if (isLoading) return;
    stickRef.current = true;
    pinToBottom();
  }, [isLoading, pinToBottom]);

  useEffect(() => {
    if (isLoading || !stickRef.current) return;
    pinToBottom();
  }, [visibleMessages.length, isLoading, pinToBottom]);

  // Balasan admin masuk realtime & tanda dibaca realtime.
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const onNewMessage = (msg) => {
      if (msg?.pengirim_role === 'admin') {
        // Balasan admin: muat ulang lalu tandai dibaca.
        queryClient.invalidateQueries({ queryKey: CHAT_QUERY_KEY });
        socket.emit('user:message:read');
        return;
      }
      // Gema pesan sendiri: hapus dari outbox HANYA setelah daftar server
      // dimuat ulang, agar bubble tidak sempat hilang dari layar.
      if (msg?.client_id) {
        queryClient.invalidateQueries({ queryKey: CHAT_QUERY_KEY }).then(() => {
          setOutbox((prev) => prev.filter((m) => m.client_id !== msg.client_id));
        });
      }
    };

    const onMessagesRead = () => {
      queryClient.invalidateQueries({ queryKey: CHAT_QUERY_KEY });
    };

    const onAdminIdentityUpdated = () => {
      queryClient.invalidateQueries({ queryKey: CHAT_QUERY_KEY });
    };

    socket.on('message:new', onNewMessage);
    socket.on('messages:read', onMessagesRead);
    socket.on('settings:admin_chat_updated', onAdminIdentityUpdated);
    return () => {
      socket.off('message:new', onNewMessage);
      socket.off('messages:read', onMessagesRead);
      socket.off('settings:admin_chat_updated', onAdminIdentityUpdated);
    };
  }, [queryClient]);

  // Pemulihan setelah koneksi pulih: ambil pesan terlewat + kirim ulang yang gagal.
  useEffect(() => {
    const recover = async () => {
      const lastId = lastIdRef.current;
      if (lastId > 0) {
        try {
          const res = await api(`/chat/messages?after=${lastId}`);
          const missed = res?.data?.messages;
          if (Array.isArray(missed) && missed.length > 0) {
            queryClient.setQueryData(CHAT_QUERY_KEY, (old) => {
              if (!old?.data?.messages) return old;
              const existing = new Set(old.data.messages.map((m) => m.id));
              const merged = [...old.data.messages, ...missed.filter((m) => !existing.has(m.id))];
              return { ...old, data: { ...old.data, messages: merged } };
            });
          }
        } catch {
          // Invalidasi di bawah tetap dijalankan.
        }
      }
      queryClient.invalidateQueries({ queryKey: CHAT_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: UNREAD_QUERY_KEY });
      outboxRef.current.filter((m) => m.status === 'failed').forEach((entry) => deliver(entry));
    };

    const socket = getSocket();
    if (socket) {
      socket.on('connect', recover);
      if (socket.connected) recover();
    }
    window.addEventListener('online', recover);

    return () => {
      if (socket) socket.off('connect', recover);
      window.removeEventListener('online', recover);
    };
  }, [deliver, queryClient]);

  // Muat pesan lebih lama (before = id tertua).
  const loadOlder = useCallback(async () => {
    const oldest = messages[0]?.id;
    if (!oldest || loadingOlder) return;
    setLoadingOlder(true);
    const el = listRef.current;
    const prevHeight = el?.scrollHeight || 0;
    try {
      const res = await api(`/chat/messages?before=${oldest}`);
      const older = res?.data?.messages;
      if (Array.isArray(older) && older.length > 0) {
        queryClient.setQueryData(CHAT_QUERY_KEY, (old) => {
          if (!old?.data?.messages) return old;
          const existing = new Set(old.data.messages.map((m) => m.id));
          const merged = [...older.filter((m) => !existing.has(m.id)), ...old.data.messages];
          return { ...old, data: { ...old.data, messages: merged, has_more: res.data.has_more } };
        });
        requestAnimationFrame(() => {
          if (el) el.scrollTop = el.scrollHeight - prevHeight;
        });
      }
    } catch {
      setErrorMsg('Gagal memuat pesan sebelumnya.');
    } finally {
      setLoadingOlder(false);
    }
  }, [messages, loadingOlder, queryClient]);

  if (isLoading && messages.length === 0) return <ChatSkeleton />;

  const adminName =
    adminIdentity?.nama ||
    messages.find((m) => m.pengirim_role === 'admin')?.pengirim_nama ||
    'Admin AbsensiQR';
  const adminPhoto = adminIdentity
    ? adminIdentity.foto_url || null
    : messages.find((m) => m.pengirim_role === 'admin' && m.pengirim_foto)?.pengirim_foto || null;

  return (
    <div className="w-full flex-1 min-h-0 flex flex-col bg-paper overflow-hidden">
      {/* Header Chat: Mobile bergaya halaman chat admin (tombol kembali kiri -> /absensi, tanpa tombol kanan), Desktop flat sesuai Stitch */}
      <header className="sticky top-0 z-20 shrink-0 w-full border-b border-border bg-paper/95 backdrop-blur-md shadow-[0_4px_12px_rgba(14,26,68,0.05)] sm:shadow-none">
        <div className="max-w-[1240px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-2.5 sm:py-3.5 flex items-center gap-3 sm:gap-3.5">
          {/* Mobile Back Button -> mengarah ke menu Absensi */}
          <button
            type="button"
            onClick={() => navigate('/absensi')}
            aria-label="Kembali ke Absensi"
            className="sm:hidden w-11 h-11 rounded-full bg-surface border border-border text-ink flex items-center justify-center shadow-[0_4px_0_rgba(14,26,68,0.08)] hover:bg-butter hover:border-ink active:translate-y-0.5 active:shadow-[0_2px_0_rgba(14,26,68,0.08)] transition-all shrink-0 cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </button>

          {adminPhoto ? (
            <img
              src={adminPhoto}
              alt={adminName}
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-full object-cover border-[1.5px] border-border-strong shrink-0 shadow-[0_2px_0_rgba(14,26,68,0.08)]"
            />
          ) : (
            <div className="grid w-10 h-10 sm:w-11 sm:h-11 shrink-0 place-items-center rounded-full border-[1.5px] border-border-strong bg-sky-tint text-ink shadow-[0_2px_0_rgba(14,26,68,0.08)]">
              <ShieldCheck className="w-5 h-5 sm:w-[22px] sm:h-[22px]" aria-hidden="true" />
            </div>
          )}

          <div className="flex flex-col min-w-0 flex-1">
            <AnimatedHeading
              text={adminName}
              as="h1"
              className="font-display font-extrabold text-[16px] sm:text-lg text-ink leading-tight tracking-tight truncate"
            />
            <p className="text-[12px] font-medium text-ink-muted leading-tight mt-0.5 truncate">
              Tim admin akan membalas pesan Anda
            </p>
          </div>
        </div>
      </header>

      {/* Area pesan langsung menyatu di kanvas paper */}
      <div
        ref={listRef}
        onScroll={handleScroll}
        data-lenis-prevent
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden no-scrollbar"
      >
        <div className="max-w-[1240px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6 flex flex-col gap-5 min-h-full">
          {hasMore && (
            <button
              type="button"
              onClick={loadOlder}
              disabled={loadingOlder}
              aria-busy={loadingOlder}
              className="self-center h-9 px-4 rounded-full bg-surface border border-border text-xs font-extrabold text-ink-soft hover:bg-surface-subtle transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed shadow-(--shadow-btn-subtle)"
            >
              {loadingOlder ? 'Memuat...' : 'Muat pesan lebih lama'}
            </button>
          )}

          {visibleMessages.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center py-12">
              <div className="w-14 h-14 rounded-full bg-surface border border-border flex items-center justify-center shadow-[0_4px_0_rgba(14,26,68,0.06)]">
                <MessageSquare className="w-6 h-6 text-ink-muted" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-ink-muted max-w-[280px] leading-relaxed">
                Belum ada pesan dalam percakapan ini.
              </p>
            </div>
          ) : (
            stream.map((item) => {
              if (item.kind === 'day') {
                return (
                  <div key={item.key} className="flex items-center justify-center my-1.5">
                    <span className="px-4 py-1.5 rounded-full bg-surface-container text-ink-muted text-[11px] sm:text-xs font-bold uppercase tracking-wider border border-border">
                      {item.label}
                    </span>
                  </div>
                );
              }

              const m = item.msg;
              const isMine = m.pengirim_role === 'user';
              const failed = m.status === 'failed';
              const hasAttachment = Boolean(m.lampiran);
              const adminAvatarSrc = adminPhoto || m.pengirim_foto;

              return (
                <div
                  key={item.key}
                  data-anim-id={item.key}
                  className={`flex items-end gap-2.5 ${isMine ? 'justify-end' : 'justify-start'}`}
                >
                  {!isMine &&
                    (adminAvatarSrc ? (
                      <img
                        src={adminAvatarSrc}
                        alt={adminName}
                        className="w-8 h-8 rounded-full object-cover border-[1.5px] border-border-strong shrink-0 mb-5 shadow-[0_2px_0_rgba(14,26,68,0.08)]"
                      />
                    ) : (
                      <span className="grid w-8 h-8 shrink-0 mb-5 place-items-center rounded-full border-[1.5px] border-border-strong bg-sky-tint text-ink shadow-[0_2px_0_rgba(14,26,68,0.08)]">
                        <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                      </span>
                    ))}

                  <div
                    className={`flex flex-col gap-1.5 max-w-[85%] sm:max-w-[60%] ${
                      isMine ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`text-[14px] leading-relaxed shadow-[0_4px_0_rgba(14,26,68,0.08)] ${
                        isMine
                          ? hasAttachment
                            ? `bg-surface text-ink border border-border p-3 sm:px-4 sm:py-3 rounded-[20px] rounded-br-[6px] flex flex-col gap-2.5 ${
                                failed ? 'border-l-[3px] border-l-tomato' : ''
                              }`
                            : `bg-ink text-white px-4 py-3 rounded-[20px] rounded-br-[6px] ${
                                failed ? 'border-l-[3px] border-tomato' : ''
                              }`
                          : 'bg-surface text-ink px-4 py-3 rounded-[20px] rounded-bl-[6px] border border-border flex flex-col gap-2.5'
                      }`}
                    >
                      {m.lampiran && !m.pending && isImage(m.lampiran_tipe) && (
                        <button
                          type="button"
                          onClick={() => setLightbox(m.lampiran_url || m.lampiran)}
                          className="block rounded-[16px] overflow-hidden border border-border bg-surface-subtle cursor-pointer"
                        >
                          <img
                            src={m.lampiran_url || m.lampiran}
                            alt={m.lampiran_nama || 'Lampiran gambar'}
                            className="w-full max-w-[300px] max-h-60 object-cover"
                          />
                        </button>
                      )}

                      {m.lampiran && m.pending && (
                        <div className="flex items-center gap-2 rounded-[14px] px-3 py-2 border border-border bg-surface-subtle text-xs font-semibold text-ink">
                          <FileText className="w-4 h-4 shrink-0 text-ink-soft" aria-hidden="true" />
                          <span className="truncate">{m.lampiran_nama || 'Mengirim lampiran...'}</span>
                        </div>
                      )}

                      {m.lampiran && !m.pending && !isImage(m.lampiran_tipe) && (
                        <a
                          href={m.lampiran_url || m.lampiran}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-3 rounded-[14px] px-3 py-2.5 border border-border bg-surface-subtle hover:bg-surface-tint/40 transition-colors"
                        >
                          <span className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 bg-status-alpha-bg text-tomato">
                            <FileText className="w-4 h-4" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[13px] font-semibold text-ink truncate">
                              {m.lampiran_nama || 'Lampiran'}
                            </span>
                            <span className="block text-[11px] font-medium tabular-nums text-ink-muted">
                              {formatFileSize(m.lampiran_ukuran)}
                            </span>
                          </span>
                          <Download className="w-4 h-4 shrink-0 text-ink-muted" aria-hidden="true" />
                        </a>
                      )}

                      {m.isi && <p className="whitespace-pre-wrap break-words">{m.isi}</p>}
                    </div>

                    <div className="flex items-center gap-1.5 px-1">
                      <span className="text-[11px] sm:text-xs font-medium text-ink-muted tabular-nums">
                        {formatClock(m.dibuat_pada)}
                      </span>
                      {isMine && (
                        <>
                          <span className="text-ink-muted/60 text-[11px]" aria-hidden="true">
                            &bull;
                          </span>
                          <StatusTanda
                            status={m.status || 'sent'}
                            dibacaPada={m.dibaca_pada}
                            error={m.error}
                            onRetry={() => retry(m)}
                          />
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Komposer bawah: Mobile gaya putih solid (seperti chat admin mobile), Desktop floating pill putih di atas paper (Stitch) */}
      <footer className="shrink-0 w-full bg-surface sm:bg-transparent border-t border-border sm:border-t-0 px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:px-0 sm:pt-2 sm:pb-4">
        <div className="max-w-[1240px] mx-auto w-full sm:px-6 lg:px-8 flex flex-col gap-2">
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl bg-status-alpha-bg border border-tomato/25 px-3.5 py-2 text-xs font-semibold text-status-alpha-text"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {(pendingFile || uploadedAttachment) && (
            <div className="rounded-2xl border border-border bg-surface p-3 shadow-(--shadow-btn-subtle) flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-surface-subtle border border-border flex items-center justify-center shrink-0">
                {isImage(uploadedAttachment?.tipe || pendingFile?.type) ? (
                  <ImageIcon className="w-4 h-4 text-ink-soft" aria-hidden="true" />
                ) : (
                  <FileText className="w-4 h-4 text-tomato" aria-hidden="true" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-extrabold text-ink truncate">
                  {uploadedAttachment?.nama || pendingFile?.name}
                </p>
                <p className="text-[11px] font-semibold text-ink-muted">
                  {uploadedAttachment
                    ? `${formatFileSize(uploadedAttachment.ukuran)} · siap dikirim`
                    : uploading
                      ? `Mengunggah ${uploadProgress}%`
                      : formatFileSize(pendingFile?.size)}
                </p>
                {uploading && (
                  <div className="mt-1.5 h-1.5 rounded-full bg-border overflow-hidden">
                    <div
                      className="h-full bg-sky transition-[width]"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                )}
              </div>
              {uploadedAttachment ? (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleSendAttachment}
                    className="h-9 px-4 rounded-full bg-ink text-white text-xs font-extrabold cursor-pointer hover:bg-ink-soft transition-colors"
                  >
                    Kirim
                  </button>
                  <button
                    type="button"
                    onClick={resetUpload}
                    aria-label="Hapus lampiran"
                    className="w-9 h-9 rounded-full bg-surface-subtle text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ) : uploading ? (
                <button
                  type="button"
                  onClick={resetUpload}
                  aria-label="Batalkan unggahan"
                  className="w-9 h-9 rounded-full bg-surface-subtle border border-border text-ink flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleUpload}
                    disabled={uploading}
                    aria-busy={uploading}
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-ink text-white text-xs font-extrabold shrink-0 cursor-pointer hover:bg-ink-soft transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    Unggah
                  </button>
                  <button
                    type="button"
                    onClick={resetUpload}
                    aria-label="Batal pilih lampiran"
                    className="w-9 h-9 rounded-full bg-surface-subtle text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          )}

          <form
            onSubmit={handleSendText}
            className="flex items-center gap-2 sm:gap-3 w-full sm:h-[52px] sm:bg-white sm:rounded-full sm:px-4 sm:border sm:border-border/80 sm:shadow-[0_2px_12px_rgba(14,26,68,0.08)]"
          >
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                aria-label="Lampirkan file"
                className="w-10 h-10 sm:w-8 sm:h-8 rounded-full text-ink-muted hover:text-ink hover:bg-surface-subtle flex items-center justify-center transition-colors shrink-0 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <Paperclip className="w-[22px] h-[22px] sm:w-5 sm:h-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                disabled={uploading}
                aria-label="Ambil foto untuk chat"
                className="w-10 h-10 sm:w-8 sm:h-8 rounded-full text-ink-muted hover:text-ink hover:bg-surface-subtle flex items-center justify-center transition-colors shrink-0 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <Camera className="w-[22px] h-[22px] sm:w-5 sm:h-5" aria-hidden="true" />
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept={ALLOWED_TYPES.join(',')}
              onChange={handleFilePicked}
              className="hidden"
              aria-hidden="true"
              tabIndex={-1}
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFilePicked}
              className="hidden"
              aria-hidden="true"
              tabIndex={-1}
            />

            <label htmlFor="chat-input" className="sr-only">
              Tulis pesan untuk Admin
            </label>
            <input
              id="chat-input"
              type="text"
              value={text}
              onChange={(event) => setText(event.target.value)}
              maxLength={2000}
              autoComplete="off"
              placeholder="Tulis pesan untuk Admin..."
              className="flex-1 min-w-0 h-11 sm:h-full bg-paper sm:bg-transparent rounded-full sm:rounded-none shadow-inner sm:shadow-none border-none text-sm font-medium sm:font-normal text-ink placeholder:text-ink-muted focus:outline-none px-4 sm:px-1"
            />

            <button
              type="submit"
              disabled={(!text.trim() && !uploadedAttachment) || uploading}
              aria-label="Kirim pesan"
              aria-busy={uploading}
              className="w-11 h-11 sm:w-9 sm:h-9 rounded-full bg-ink text-butter hover:bg-ink-soft active:translate-y-0.5 transition-all flex items-center justify-center shrink-0 shadow-[0_4px_0_rgba(14,26,68,0.22)] sm:shadow-sm cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <SendHorizontal className="w-5 h-5 sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
            </button>
          </form>
        </div>
      </footer>

      {/* Lightbox gambar */}
      {lightbox && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Tutup gambar"
            onClick={() => setLightbox(null)}
            className="absolute inset-0 bg-ink/80 cursor-default"
          />
          <div className="relative max-w-3xl w-full">
            <img
              src={lightbox}
              alt="Lampiran diperbesar"
              className="w-full max-h-[80dvh] object-contain rounded-2xl"
            />
            <button
              type="button"
              onClick={() => setLightbox(null)}
              aria-label="Tutup"
              className="absolute -top-3 -right-3 w-9 h-9 rounded-full bg-surface text-ink flex items-center justify-center shadow-lg cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function UserChatPage() {
  return (
    <React.Suspense fallback={<ChatSkeleton />}>
      <ChatContent />
    </React.Suspense>
  );
}
