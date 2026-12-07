import React from 'react';

export function Skeleton({ className = '' }) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />;
}

export function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-24 w-full rounded-3xl" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {Array.from({ length: 5 }).map((_, idx) => (
          <Skeleton key={idx} className="h-32 w-full rounded-3xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <Skeleton className="xl:col-span-7 h-96 rounded-3xl" />
        <Skeleton className="xl:col-span-5 h-96 rounded-3xl" />
      </div>
    </div>
  );
}

export function UserPageSkeleton() {
  return (
    <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col gap-5" role="status" aria-label="Memuat konten">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <Skeleton className="h-9 w-56 rounded-2xl" />
        <Skeleton className="h-11 w-64 rounded-full" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <Skeleton className="lg:col-span-7 h-[430px] rounded-3xl" />
        <div className="lg:col-span-5 flex flex-col gap-5">
          <Skeleton className="h-40 rounded-3xl" />
          <Skeleton className="h-56 rounded-3xl" />
        </div>
      </div>
    </div>
  );
}

export function ChatSkeleton() {
  return (
    <div className="w-full flex-1 min-h-0 flex flex-col bg-paper overflow-hidden" role="status" aria-label="Memuat percakapan">
      <div className="w-full border-b border-border bg-paper">
        <div className="max-w-[1240px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-3.5 flex items-center gap-3.5">
          <Skeleton className="w-11 h-11 rounded-full shrink-0" />
          <div className="flex flex-col gap-2 flex-1">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-48" />
          </div>
        </div>
      </div>
      <div className="flex-1 max-w-[1240px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-4">
        <Skeleton className="h-7 w-40 rounded-full self-center" />
        <Skeleton className="h-16 w-[70%] sm:w-[45%] rounded-[20px]" />
        <Skeleton className="h-14 w-[60%] sm:w-[40%] rounded-[20px] self-end" />
        <Skeleton className="h-20 w-[68%] sm:w-[48%] rounded-[20px]" />
      </div>
      <div className="max-w-[1240px] mx-auto w-full px-3 sm:px-6 lg:px-8 pb-4">
        <Skeleton className="h-[52px] w-full rounded-full" />
      </div>
    </div>
  );
}

export function SettingSkeleton() {
  return (
    <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col gap-5" role="status" aria-label="Memuat pengaturan">
      <Skeleton className="h-9 w-64 rounded-2xl" />
      <Skeleton className="h-64 w-full rounded-3xl" />
      <Skeleton className="h-56 w-full rounded-3xl" />
      <Skeleton className="h-72 w-full rounded-3xl" />
    </div>
  );
}

export function TableSkeleton({ rows = 6 }) {
  return (
    <div className="bg-surface rounded-3xl p-6 shadow-(--shadow-card) flex flex-col gap-4">
      <Skeleton className="h-10 w-64" />
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-14 w-full rounded-2xl" />
      ))}
    </div>
  );
}
