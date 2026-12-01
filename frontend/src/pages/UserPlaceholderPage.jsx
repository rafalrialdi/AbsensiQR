import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, QrCode } from 'lucide-react';
import { getAuthToken, getAuthUser, clearAuthSession } from '../lib/auth';
import { Logo } from '../components/Logo';
import { api } from '../lib/api';

export default function UserPlaceholderPage() {
  const navigate = useNavigate();
  const user = getAuthUser();

  useEffect(() => {
    const token = getAuthToken();
    const currentUser = getAuthUser();
    if (!token || !currentUser) {
      navigate('/login', { replace: true });
    }
  }, [navigate]);

  const handleLogout = async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    } finally {
      clearAuthSession();
      navigate('/login', { replace: true });
    }
  };

  return (
    <div className="min-h-screen bg-paper flex flex-col items-center justify-center p-6">
      <div className="bg-surface rounded-3xl p-8 max-w-md w-full text-center shadow-(--shadow-card-physical) border-2 border-ink/10 flex flex-col items-center gap-4">
        <Logo variant="light" />
        <div className="w-14 h-14 rounded-full bg-sky-tint text-sky flex items-center justify-center mt-2">
          <QrCode className="w-7 h-7" />
        </div>
        <h1 className="font-display font-extrabold text-2xl text-ink">
          Halo, {user?.nama || 'Karyawan'}
        </h1>
        <p className="text-sm text-ink-soft">
          Anda berhasil masuk sebagai <strong>Karyawan ({user?.role})</strong>. Halaman
          Presensi Karyawan siap dibangun pada tahap berikutnya.
        </p>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-butter text-ink text-sm font-extrabold shadow-(--shadow-btn) cursor-pointer"
            >
              <span>Kembali ke Admin</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-ink text-white text-sm font-extrabold shadow-(--shadow-btn) cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar</span>
          </button>
        </div>
      </div>
    </div>
  );
}
