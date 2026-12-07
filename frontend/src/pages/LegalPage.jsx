import React, { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, CalendarDays, ShieldCheck, FileText } from 'lucide-react';
import { Logo } from '../components/Logo';

const LAST_UPDATED = '6 Desember 2026';

function LegalLayout({ icon: Icon, eyebrow, title, description, children }) {
  const location = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  return (
    <div className="min-h-screen flex flex-col bg-paper text-ink selection:bg-butter selection:text-ink">
      <header className="w-full px-5 sm:px-8 lg:px-16 py-6 flex items-center justify-between gap-4">
        <Link
          to="/login"
          aria-label="Kembali ke halaman masuk"
          className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky"
        >
          <Logo variant="light" />
        </Link>
        <Link
          to="/login"
          className="inline-flex items-center gap-2 rounded-full border-2 border-border-strong bg-white px-4 py-2 text-xs font-extrabold text-ink transition-colors hover:border-ink hover:bg-surface-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky sm:text-sm"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
          <span>Kembali ke Login</span>
        </Link>
      </header>

      <main className="w-full flex-grow px-4 pb-10 pt-2 sm:px-6 sm:pb-14">
        <div className="mx-auto w-full max-w-3xl">
          <div className="mb-6 flex flex-wrap items-center gap-2 text-xs font-semibold text-ink-muted">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-white px-3 py-1">
              <Icon className="h-3.5 w-3.5 text-sky" strokeWidth={2.5} />
              <span>{eyebrow}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-white px-3 py-1">
              <CalendarDays className="h-3.5 w-3.5 text-sky" strokeWidth={2.5} />
              <span>Terakhir diperbarui: {LAST_UPDATED}</span>
            </span>
          </div>

          <article className="rounded-[28px] border-[1.5px] border-border bg-white p-6 shadow-(--shadow-card-physical) sm:p-9 lg:p-10">
            <h1 className="font-display text-[28px] font-extrabold tracking-tight text-ink sm:text-[34px]">
              {title}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-[15px]">{description}</p>

            <div className="mt-7 space-y-7 border-t border-border pt-7 sm:space-y-8">{children}</div>
          </article>

          <div className="mt-6 rounded-2xl border border-border-strong bg-surface-subtle p-4 text-xs leading-relaxed text-ink-soft sm:p-5 sm:text-sm">
            Dengan menggunakan layanan AbsensiQR, Anda dianggap telah membaca dan menyetujui{' '}
            <Link
              to="/kebijakan-privasi"
              className="font-bold text-ink underline decoration-border-strong decoration-2 underline-offset-2 transition-colors hover:text-sky hover:decoration-sky"
            >
              Kebijakan Privasi
            </Link>{' '}
            serta{' '}
            <Link
              to="/syarat-layanan"
              className="font-bold text-ink underline decoration-border-strong decoration-2 underline-offset-2 transition-colors hover:text-sky hover:decoration-sky"
            >
              Syarat Layanan
            </Link>{' '}
            yang berlaku.
          </div>
        </div>
      </main>

      <footer className="w-full px-5 pb-6 pt-2 text-center sm:px-8">
        <p className="mx-auto flex max-w-3xl flex-col items-center justify-center gap-y-1 text-xs leading-relaxed text-ink-muted sm:flex-row sm:flex-wrap sm:gap-x-2">
          <span>Hak Cipta &copy; 2026 Absensi QR</span>
          <span aria-hidden="true" className="hidden text-border-strong sm:inline">
            &middot;
          </span>
          <span>Sistem Absensi Berbasis GPS &amp; Scan QR</span>
          <span aria-hidden="true" className="hidden text-border-strong sm:inline">
            &middot;
          </span>
          <Link
            to="/kebijakan-privasi"
            className="font-semibold text-ink-soft underline decoration-border-strong decoration-2 underline-offset-2 transition-colors hover:text-sky hover:decoration-sky"
          >
            Kebijakan Privasi
          </Link>
          <span aria-hidden="true" className="hidden text-border-strong sm:inline">
            &middot;
          </span>
          <Link
            to="/syarat-layanan"
            className="font-semibold text-ink-soft underline decoration-border-strong decoration-2 underline-offset-2 transition-colors hover:text-sky hover:decoration-sky"
          >
            Syarat Layanan
          </Link>
        </p>
      </footer>
    </div>
  );
}

function LegalSection({ number, title, children }) {
  return (
    <section className="scroll-mt-24">
      <h2 className="font-display text-base font-extrabold text-ink sm:text-lg">
        <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-lg bg-sky-tint align-middle text-xs font-extrabold text-sky">
          {number}
        </span>
        <span className="align-middle">{title}</span>
      </h2>
      <div className="mt-2.5 space-y-2.5 text-sm leading-relaxed text-ink-soft sm:text-[15px]">
        {children}
      </div>
    </section>
  );
}

function LegalList({ children }) {
  return <ul className="list-disc space-y-1.5 pl-5 marker:text-sky">{children}</ul>;
}

export function PrivacyPolicyPage() {
  return (
    <LegalLayout
      icon={ShieldCheck}
      eyebrow="Kebijakan Privasi"
      title="Kebijakan Privasi AbsensiQR"
      description="Kebijakan ini menjelaskan data apa yang dikumpulkan saat Anda menggunakan AbsensiQR, bagaimana data tersebut digunakan, serta hak Anda atas data pribadi Anda."
    >
      <LegalSection number="1" title="Data yang Kami Kumpulkan">
        <p>
          Kami hanya mengumpulkan data yang diperlukan untuk menjalankan fungsi absensi dan
          pengelolaan kehadiran karyawan:
        </p>
        <LegalList>
          <li>
            <strong className="text-ink">Data identitas:</strong> nama, NIP, alamat email, nomor
            telepon, jabatan, departemen, dan status kepegawaian.
          </li>
          <li>
            <strong className="text-ink">Data kehadiran:</strong> tanggal, jam masuk dan keluar,
            shift kerja, status presensi, serta catatan izin, sakit, atau cuti.
          </li>
          <li>
            <strong className="text-ink">Data lokasi:</strong> koordinat GPS pada saat Anda melakukan
            absensi, yang digunakan untuk memverifikasi bahwa absensi dilakukan di area kantor yang
            ditentukan.
          </li>
          <li>
            <strong className="text-ink">Data perangkat dan teknis:</strong> alamat IP, jenis
            peramban, dan log aktivitas yang diperlukan untuk keamanan sistem.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection number="2" title="Tujuan Penggunaan Data">
        <LegalList>
          <li>Mencatat dan memverifikasi kehadiran karyawan secara akurat.</li>
          <li>Menyusun rekap absensi, laporan kehadiran, dan perhitungan terkait penggajian.</li>
          <li>Memvalidasi pemindaian QR dan lokasi absensi untuk mencegah kecurangan.</li>
          <li>Menjaga keamanan akun, mendeteksi penyalahgunaan, dan menangani gangguan teknis.</li>
          <li>Memenuhi kewajiban administratif serta kepatuhan terhadap peraturan yang berlaku.</li>
        </LegalList>
      </LegalSection>

      <LegalSection number="3" title="Dasar dan Batasan Pemrosesan">
        <p>
          Data pribadi diproses berdasarkan hubungan kerja antara Anda dan perusahaan, kewajiban
          hukum yang berlaku, serta persetujuan Anda pada fitur tertentu. Kami tidak menggunakan data
          kehadiran untuk tujuan pemasaran dan tidak menjual data pribadi kepada pihak ketiga.
        </p>
      </LegalSection>

      <LegalSection number="4" title="Penyimpanan dan Keamanan Data">
        <p>
          Data disimpan pada server milik perusahaan dengan pembatasan akses berbasis peran. Kata
          sandi disimpan dalam bentuk terenkripsi, komunikasi data dilindungi enkripsi, dan akses
          administratif dibatasi hanya untuk personel yang berwenang.
        </p>
        <p>
          Data kehadiran disimpan selama masa hubungan kerja dan setelahnya sesuai kebutuhan
          administrasi serta ketentuan hukum yang berlaku. Setelah tidak lagi diperlukan, data akan
          dihapus atau dianonimkan secara aman.
        </p>
      </LegalSection>

      <LegalSection number="5" title="Berbagi Data dengan Pihak Ketiga">
        <p>
          Data hanya dapat dibagikan kepada pihak ketiga apabila diperlukan untuk operasional
          layanan, misalnya penyedia infrastruktur server, atau apabila diwajibkan oleh hukum,
          proses peradilan, atau permintaan resmi dari otoritas yang berwenang. Pihak ketiga tersebut
          terikat kewajiban menjaga kerahasiaan data.
        </p>
      </LegalSection>

      <LegalSection number="6" title="Hak Anda atas Data Pribadi">
        <LegalList>
          <li>Melihat dan meminta salinan data pribadi yang kami simpan.</li>
          <li>Meminta perbaikan data yang tidak akurat atau tidak lengkap.</li>
          <li>Meminta penghapusan data sepanjang tidak bertentangan dengan kewajiban hukum.</li>
          <li>Menolak atau menarik persetujuan atas pemrosesan data tertentu.</li>
          <li>Mengajukan keberatan atas pemrosesan yang dianggap tidak sesuai.</li>
        </LegalList>
        <p>
          Permintaan dapat diajukan kepada HRD atau administrator sistem di kantor Anda. Kami akan
          menindaklanjuti permintaan tersebut dalam waktu yang wajar setelah memverifikasi identitas
          pemohon.
        </p>
      </LegalSection>

      <LegalSection number="7" title="Cookie dan Penyimpanan Lokal">
        <p>
          AbsensiQR menggunakan penyimpanan lokal peramban untuk menyimpan sesi masuk dan preferensi
          tampilan. Data ini tidak digunakan untuk pelacakan iklan. Anda dapat menghapusnya kapan
          saja melalui pengaturan peramban, namun sesi masuk akan berakhir.
        </p>
      </LegalSection>

      <LegalSection number="8" title="Perubahan Kebijakan">
        <p>
          Kebijakan ini dapat diperbarui seiring perubahan fitur atau peraturan yang berlaku.
          Perubahan penting akan diinformasikan melalui aplikasi atau kanal komunikasi resmi
          perusahaan. Tanggal pembaruan terakhir selalu dicantumkan di bagian atas halaman ini.
        </p>
      </LegalSection>

      <LegalSection number="9" title="Hubungi Kami">
        <p>
          Pertanyaan mengenai kebijakan privasi ini dapat disampaikan kepada HRD atau administrator
          AbsensiQR di kantor Anda melalui kanal komunikasi resmi perusahaan.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}

export function TermsOfServicePage() {
  return (
    <LegalLayout
      icon={FileText}
      eyebrow="Syarat Layanan"
      title="Syarat Layanan AbsensiQR"
      description="Syarat ini mengatur penggunaan aplikasi AbsensiQR sebagai sarana pencatatan kehadiran karyawan berbasis GPS dan pemindaian QR."
    >
      <LegalSection number="1" title="Penerimaan Syarat">
        <p>
          Dengan masuk dan menggunakan AbsensiQR, Anda menyatakan telah membaca, memahami, dan
          menyetujui seluruh syarat layanan ini. Apabila Anda tidak menyetujui sebagian atau seluruh
          syarat, mohon tidak menggunakan layanan.
        </p>
      </LegalSection>

      <LegalSection number="2" title="Kelayakan dan Akun Pengguna">
        <LegalList>
          <li>Layanan hanya diperuntukkan bagi karyawan yang terdaftar secara resmi di perusahaan.</li>
          <li>Akun bersifat pribadi dan tidak boleh dibagikan, dipinjamkan, atau dialihkan.</li>
          <li>Anda bertanggung jawab menjaga kerahasiaan kata sandi dan seluruh aktivitas akun.</li>
          <li>
            Segera laporkan kepada HRD atau administrator apabila terdapat indikasi penggunaan akun
            tanpa izin.
          </li>
        </LegalList>
      </LegalSection>

      <LegalSection number="3" title="Kewajiban Pengguna">
        <LegalList>
          <li>Memberikan data identitas dan informasi kehadiran yang benar dan akurat.</li>
          <li>Melakukan absensi secara pribadi pada waktu dan lokasi yang telah ditentukan.</li>
          <li>Tidak memalsukan absensi, memindai QR untuk orang lain, atau memanipulasi lokasi.</li>
          <li>Tidak mengunggah berkas yang berisi malware atau konten yang melanggar hukum.</li>
          <li>Tidak berupaya mengakses data, sistem, atau akun milik pengguna lain tanpa izin.</li>
        </LegalList>
      </LegalSection>

      <LegalSection number="4" title="Ketentuan Absensi GPS dan QR">
        <p>
          Absensi dinyatakan sah apabila dilakukan melalui akun pengguna sendiri, memindai QR resmi
          yang berlaku pada periode tersebut, dan berada dalam radius lokasi kantor yang ditetapkan.
          Apabila GPS tidak aktif, izin lokasi ditolak, atau perangkat tidak mendukung, absensi dapat
          ditolak oleh sistem.
        </p>
        <p>
          Ketidaksesuaian lokasi, pemindaian QR kedaluwarsa, atau absensi ganda dapat menyebabkan
          absensi tidak tercatat. Permasalahan tersebut wajib dilaporkan kepada HRD untuk
          diselesaikan sesuai kebijakan kehadiran perusahaan.
        </p>
      </LegalSection>

      <LegalSection number="5" title="Ketersediaan Layanan">
        <p>
          Kami berupaya menjaga layanan tetap tersedia, namun tidak menjamin layanan bebas dari
          gangguan. Pemeliharaan, pembaruan sistem, gangguan jaringan, atau keadaan di luar kendali
          dapat menyebabkan layanan tidak dapat diakses sementara. Pengguna dianjurkan melakukan
          absensi lebih awal agar tidak melewati batas waktu.
        </p>
      </LegalSection>

      <LegalSection number="6" title="Hak Kekayaan Intelektual">
        <p>
          Seluruh elemen aplikasi, termasuk perangkat lunak, desain antarmuka, logo, dan konten,
          merupakan milik perusahaan atau pemberi lisensinya. Pengguna tidak diperkenankan menyalin,
          memodifikasi, atau mendistribusikan bagian mana pun tanpa izin tertulis.
        </p>
      </LegalSection>

      <LegalSection number="7" title="Penangguhan dan Pengakhiran Akses">
        <p>
          Akses dapat dibatasi atau dihentikan apabila terdapat pelanggaran terhadap syarat ini,
          indikasi kecurangan absensi, penyalahgunaan akun, atau alasan keamanan lainnya. Pengakhiran
          akses juga dilakukan ketika hubungan kerja berakhir, sesuai kebijakan perusahaan.
        </p>
      </LegalSection>

      <LegalSection number="8" title="Batasan Tanggung Jawab">
        <p>
          Perusahaan tidak bertanggung jawab atas kerugian yang timbul akibat penggunaan yang tidak
          sesuai syarat, kegagalan perangkat atau jaringan pengguna, atau tindakan pihak ketiga di
          luar kendali perusahaan. Ketentuan ini tidak membatasi hak karyawan yang dijamin oleh
          peraturan perundang-undangan yang berlaku.
        </p>
      </LegalSection>

      <LegalSection number="9" title="Perubahan Syarat dan Hukum yang Berlaku">
        <p>
          Syarat layanan ini dapat diperbarui sewaktu-waktu. Versi terbaru akan ditampilkan pada
          halaman ini beserta tanggal pembaruan. Penggunaan layanan setelah pembaruan berarti Anda
          menyetujui syarat yang berlaku. Syarat ini tunduk pada hukum yang berlaku di Republik
          Indonesia.
        </p>
      </LegalSection>

      <LegalSection number="10" title="Kontak">
        <p>
          Pertanyaan atau laporan terkait syarat layanan ini dapat disampaikan kepada HRD atau
          administrator sistem melalui kanal komunikasi resmi perusahaan.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
