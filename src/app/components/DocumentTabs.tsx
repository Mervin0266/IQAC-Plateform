import React from 'react';
import { FileText, BookOpen, PenTool, ClipboardCheck, Users, Target } from 'lucide-react';

interface DocumentTabsProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

export function DocumentTabs({ activeTab, setActiveTab }: DocumentTabsProps) {
  const tabs = [
    { id: 'syllabus', label: 'Syllabus', icon: BookOpen, count: 24 },
    { id: 'lesson-plan', label: 'Lesson Plan', icon: FileText, count: 18 },
    { id: 'teaching-notes', label: 'Teaching Notes', icon: PenTool, count: 32 },
    { id: 'assessments', label: 'Assessments', icon: ClipboardCheck, count: 15 },
    { id: 'attendance', label: 'Attendance', icon: Users, count: 42 },
    { id: 'co-po-mapping', label: 'CO-PO Mapping', icon: Target, count: 8 },
  ];

  return (
    <div className="bg-white rounded-xl shadow-xs border border-[#E2E8F0] overflow-hidden">
      <div className="flex overflow-x-auto" role="group" aria-label="Course document categories">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center space-x-2 px-5 py-3.5 border-b-2 font-semibold text-xs transition-colors whitespace-nowrap focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2957A4]/30 ${
                isActive
                  ? 'border-[#2957A4] text-[#2957A4] bg-[#EEF3FB]/60'
                  : 'border-transparent text-[#475569] hover:text-[#201E1E] hover:bg-[#F8FAFC]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] tabular-nums ${
                  isActive
                    ? 'bg-[#2957A4] text-white'
                    : 'bg-[#F8FAFC] text-[#475569] border border-[#E2E8F0]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}