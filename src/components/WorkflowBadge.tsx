import React from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Clock,
  FileEdit,
  Flame,
  Send,
  ShieldCheck,
} from 'lucide-react';
import type { WorkflowStatus } from '../types/archive';
import { getWorkflowStatusStyle } from '../utils/rbac';

interface WorkflowBadgeProps {
  status: WorkflowStatus;
}

export const WorkflowBadge: React.FC<WorkflowBadgeProps> = ({ status }) => {
  const style = getWorkflowStatusStyle(status);

  const renderIcon = () => {
    switch (status) {
      case 'Draft':
        return <FileEdit className="h-3 w-3 shrink-0" />;
      case 'Perlu Revisi':
        return <AlertTriangle className="h-3 w-3 shrink-0" />;
      case 'Disetujui Pimpinan':
        return <ShieldCheck className="h-3 w-3 shrink-0" />;
      case 'Menunggu Persetujuan Pengolah':
      case 'Sedang Diproses Pengolah':
        return <Send className="h-3 w-3 shrink-0" />;
      case 'Selesai Diproses':
      case 'Menunggu Pengelolaan Arsip':
      case 'Dalam Pengelolaan Arsip':
      case 'Dalam Masa Retensi':
        return <CheckCircle2 className="h-3 w-3 shrink-0" />;
      case 'Jadwal Usulan Pemusnahan':
        return <Flame className="h-3 w-3 shrink-0" />;
      case 'Selesai Diarsipkan':
        return <Archive className="h-3 w-3 shrink-0" />;
      default:
        return <Clock className="h-3 w-3 shrink-0" />;
    }
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${style.bgClass} ${style.borderClass} ${style.textClass}`}
    >
      {renderIcon()}
      <span>{style.text}</span>
    </span>
  );
};
