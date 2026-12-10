import React, { useState, useEffect } from 'react';
import { AppShell, PageHeader } from './design-system';
import { FilterBar } from './FilterBar';
import { DocumentTabs } from './DocumentTabs';
import { DocumentGrid } from './DocumentGrid';
import { UploadButton } from './UploadButton';
import { useAuth } from '../contexts/AuthContext';
import { Button } from './ui/button';
import { RefreshCw, Trash2, AlertTriangle, FileText } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from './ui/dialog';

interface CourseFilesPageProps {
  onNavigate: (page: string) => void;
}

export function CourseFilesPage({ onNavigate }: CourseFilesPageProps) {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState('syllabus');
  const [filters, setFilters] = useState({
    campus: '',
    department: '',
    semester: '',
    courseCode: ''
  });
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isClearOpen, setIsClearOpen] = useState(false);
  const [clearLoading, setClearLoading] = useState(false);

  const fetchDocuments = async () => {
    if (!user?.token) return;
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/documents`, {
        headers: {
          'Authorization': `Bearer ${user.token}`
        }
      });

      if (response.status === 401) {
        logout();
        return;
      }

      const data = await response.json();
      if (data.success) {
        setDocuments(data.data);
      } else {
        setError(data.message || 'Failed to fetch documents');
      }
    } catch (err) {
      console.error('Error fetching documents:', err);
      setError('Connection error. Could not load documents.');
    } finally {
      setLoading(false);
    }
  };

  const handleClearAll = async () => {
    try {
      setClearLoading(true);
      const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/documents/clear-all?confirmAll=true&confirmation=CONFIRM_UNIVERSITY_CLEAR`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${user?.token || localStorage.getItem('token')}`
        }
      });
      const data = await res.json();
      if (data.success) {
        setDocuments([]);
        setIsClearOpen(false);
      } else {
        alert(data.message || 'Failed to clear course documents');
      }
    } catch (err) {
      console.error('Error clearing documents:', err);
      alert('Network error while clearing course documents');
    } finally {
      setClearLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, [user]);

  return (
    <AppShell currentPage="course-files" onNavigate={onNavigate}>
      <div className="space-y-6">
        {/* Universal Page Header */}
        <PageHeader
          breadcrumbs={[
            { label: 'Academics' },
            { label: 'Course Files', active: true }
          ]}
          title="Course Files & Documentation"
          badge={`${documents.length} Files`}
          description="Manage and organize course syllabi, lesson plans, teaching notes, assessments, and CO-PO mappings"
          actions={
            <div className="flex items-center gap-2 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={fetchDocuments}
                className="border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#201E1E] text-xs font-semibold h-9 rounded-lg flex items-center gap-1.5"
                title="Refresh Course Documents"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#475569] ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>Refresh</span>
              </Button>

              {user && (user.role === 'admin' || user.role === 'coordinator' || user.role === 'hod') && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsClearOpen(true)}
                  className="border-[#B42318]/25 bg-white hover:bg-[#FEF2F2] text-[#B42318] text-xs font-semibold h-9 rounded-lg flex items-center gap-1.5"
                  title="Clear All Course Files"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Clear Data</span>
                </Button>
              )}
            </div>
          }
        />

        {error && (
          <div role="alert" className="bg-[#FEF2F2] border border-[#B42318]/25 text-[#B42318] rounded-xl px-4 py-3 text-xs flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 font-medium">
              <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
              {error}
            </span>
            <Button variant="outline" size="sm" onClick={fetchDocuments} className="h-7 text-xs border-[#B42318]/30 text-[#B42318]">
              Retry
            </Button>
          </div>
        )}

        {/* Filter Bar */}
        <FilterBar filters={filters} setFilters={setFilters} />

        {/* Document Tabs */}
        <DocumentTabs activeTab={activeTab} setActiveTab={setActiveTab} />

        {/* Document Grid */}
        <div className="relative">
          <DocumentGrid
            activeTab={activeTab}
            filters={filters}
            documents={documents}
            onRefresh={fetchDocuments}
          />

          {/* Upload Button */}
          <UploadButton activeTab={activeTab} onRefresh={fetchDocuments} />
        </div>
      </div>

      {/* Clear Documents Confirmation Dialog */}
      <Dialog open={isClearOpen} onOpenChange={setIsClearOpen}>
        <DialogContent className="w-[min(95vw,28rem)] bg-white border border-[#E2E8F0] rounded-xl p-6">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#B42318] text-base font-semibold">
              <AlertTriangle className="w-5 h-5 text-[#B42318]" aria-hidden="true" />
              Clear All Course Documents
            </DialogTitle>
            <DialogDescription className="py-2 text-xs text-[#475569] leading-relaxed">
              Are you sure you want to permanently delete all uploaded course files and documentation for this section? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-wrap gap-2 sm:justify-end pt-3 border-t border-[#E2E8F0]">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsClearOpen(false)}
              disabled={clearLoading}
              className="h-9 text-xs border-[#E2E8F0] text-[#201E1E]"
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={handleClearAll}
              disabled={clearLoading}
              className="h-9 text-xs bg-[#B42318] hover:bg-[#912018] text-white flex items-center gap-2"
            >
              {clearLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
              <span>{clearLoading ? 'Clearing...' : 'Confirm Clear Data'}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}