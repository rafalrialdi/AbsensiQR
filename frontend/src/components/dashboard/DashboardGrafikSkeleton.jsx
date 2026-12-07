import React from 'react';
import { Skeleton } from '../SkeletonLoader';

/** Skeleton untuk tiga kartu grafik (garis, bar, donut). */
export function DashboardGrafikSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="bg-surface rounded-3xl p-6 shadow-(--shadow-card) flex flex-col gap-4">
        <Skeleton className="h-6 w-44 rounded-xl" />
        <Skeleton className="h-[300px] w-full rounded-2xl" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-surface rounded-3xl p-6 shadow-(--shadow-card) flex flex-col gap-4">
          <Skeleton className="h-6 w-40 rounded-xl" />
          <Skeleton className="h-[300px] w-full rounded-2xl" />
        </div>
        <div className="bg-surface rounded-3xl p-6 shadow-(--shadow-card) flex flex-col gap-4">
          <Skeleton className="h-6 w-36 rounded-xl" />
          <Skeleton className="h-[300px] w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}
