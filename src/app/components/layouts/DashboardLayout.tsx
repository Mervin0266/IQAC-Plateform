import React, { Suspense } from 'react';
import { Outlet } from 'react-router';
import { DashboardWorkspaceProvider } from '../../contexts/DashboardWorkspaceContext';

function DashboardLoading() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="w-10 h-10 border-3 border-[#2957A4] border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-[#475569] font-medium">Loading Dashboard Workspace...</p>
      </div>
    </div>
  );
}

export function DashboardLayout() {
  return (
    <DashboardWorkspaceProvider>
      <div className="min-h-screen bg-[#F8FAFC]">
        <Suspense fallback={<DashboardLoading />}>
          <Outlet />
        </Suspense>
      </div>
    </DashboardWorkspaceProvider>
  );
}
