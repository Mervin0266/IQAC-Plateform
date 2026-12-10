import React from 'react';
import { AppShell } from './design-system/AppShell';
import { LucideIcon } from 'lucide-react';

interface GenericPageProps {
  onNavigate: (page: string) => void;
  currentPage: string;
  title: string;
  subtitle: string;
  icon?: LucideIcon;
  children: React.ReactNode;
}

export function GenericPage({ onNavigate, currentPage, title, subtitle, children }: GenericPageProps) {
  return (
    <AppShell currentPage={currentPage} onNavigate={onNavigate}>
      <div className="space-y-6">
        {/* Page Title */}
        <div className="mb-8">
          <h1 className="text-2xl font-semibold text-[#201E1E] mb-2">{title}</h1>
          <p className="text-[#475569]">{subtitle}</p>
        </div>

        {children}
      </div>
    </AppShell>
  );
}