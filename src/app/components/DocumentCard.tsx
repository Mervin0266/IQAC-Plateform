import React from 'react';
import { FileText, Download, Eye, MoreVertical, CheckCircle, Clock, XCircle } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './ui/dropdown-menu';
import { useAuth } from '../contexts/AuthContext';
import { hasFeatureAccess } from '../config/permissions';

interface DocumentCardProps {
  document: {
    id: string;
    name: string;
    uploadedBy: string;
    uploadDate: string;
    status: 'approved' | 'pending' | 'rejected';
    size: string;
    courseCode: string;
    semester: string;
  };
  onRefresh?: () => void;
}

export function DocumentCard({ document, onRefresh }: DocumentCardProps) {
  const { user, logout } = useAuth();
  
  const handleDelete = async () => {
    if (!user?.token) return;
    
    // Safety guard for mock documents
    if (document.id.startsWith('mock-')) {
      alert('Mock documents cannot be deleted from the database. Try uploading a new document and deleting that instead.');
      return;
    }

    if (!window.confirm(`Are you sure you want to delete "${document.name}"?`)) {
      return;
    }

    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/documents/${document.id}`, {
        method: 'DELETE',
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
        if (onRefresh) onRefresh();
      } else {
        alert(data.message || 'Failed to delete document');
      }
    } catch (err) {
      console.error('Error deleting document:', err);
      alert('Connection error. Could not delete document.');
    }
  };
  
  const getStatusIcon = () => {
    switch (document.status) {
      case 'approved':
        return <CheckCircle className="w-3.5 h-3.5 text-[#067647]" aria-hidden="true" />;
      case 'pending':
        return <Clock className="w-3.5 h-3.5 text-[#8A5C00]" aria-hidden="true" />;
      case 'rejected':
        return <XCircle className="w-3.5 h-3.5 text-[#B42318]" aria-hidden="true" />;
      default:
        return <Clock className="w-3.5 h-3.5 text-[#475569]" aria-hidden="true" />;
    }
  };

  const getStatusColor = () => {
    switch (document.status) {
      case 'approved':
        return 'bg-[#ECFDF3] text-[#067647] border-[#067647]/25';
      case 'pending':
        return 'bg-[#FFF4D8] text-[#5C4518] border-[#D2AE6D]/70';
      case 'rejected':
        return 'bg-[#FEF2F2] text-[#B42318] border-[#B42318]/25';
      default:
        return 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]';
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  };

  return (
    <div className="bg-white rounded-xl shadow-xs border border-[#E2E8F0] p-4 hover:border-[#2957A4]/40 transition-colors">
      {/* Header */}
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 bg-[#EEF3FB] rounded-lg flex items-center justify-center">
            <FileText className="w-4 h-4 text-[#2957A4]" aria-hidden="true" />
          </div>
          <div className="flex-1">
            <div className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${getStatusColor()}`}>
              {getStatusIcon()}
              <span className="capitalize">{document.status}</span>
            </div>
          </div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`Actions for ${document.name}`}
              className="p-1.5 hover:bg-[#F8FAFC] rounded-md transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#2957A4]/30"
            >
              <MoreVertical className="w-4 h-4 text-[#475569]" aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem>
              <Eye className="w-4 h-4 mr-2" aria-hidden="true" />
              Preview
            </DropdownMenuItem>
            <DropdownMenuItem>
              <Download className="w-4 h-4 mr-2" aria-hidden="true" />
              Download
            </DropdownMenuItem>
            {user && hasFeatureAccess(user.role, 'canDelete') && (
              <DropdownMenuItem className="text-[#B42318]" onClick={handleDelete}>
                Delete
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Document Name */}
      <h3 className="text-sm font-semibold text-[#201E1E] mb-2 line-clamp-2 leading-snug">
        {document.name}
      </h3>

      {/* Course Info */}
      <div className="flex items-center space-x-3 text-xs text-[#475569] mb-3">
        <span className="bg-[#EEF3FB] text-[#2957A4] border border-[#2957A4]/20 px-2 py-0.5 rounded-md font-semibold">
          {document.courseCode}
        </span>
        <span>Sem {document.semester}</span>
      </div>

      {/* Footer */}
      <div className="pt-3 border-t border-[#E2E8F0]">
        <div className="flex items-center justify-between text-xs text-[#475569]">
          <div>
            <p className="font-semibold text-[#201E1E]">{document.uploadedBy}</p>
            <p className="text-[11px]">{formatDate(document.uploadDate)}</p>
          </div>
          <span className="text-[11px] bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-0.5 rounded-md font-medium tabular-nums">
            {document.size}
          </span>
        </div>
      </div>
    </div>
  );
}