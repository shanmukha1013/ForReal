import React from 'react';
import { AlertCircle, Ban, Camera, Check, CheckCheck, Clock, FileText, Mic } from 'lucide-react';

// Clock: sending. One tick: sent. Two ticks: delivered. Two strong ticks: read.
export const Ticks = ({ message, size = 16 }) => {
  if (message.isDeleted) return null;
  const [Icon, label, tone] = message.isFailed ? [AlertCircle, 'Not sent', 'text-text']
    : message.isLocal ? [Clock, 'Sending', 'text-muted']
      : message.isRead ? [CheckCheck, 'Read', 'text-primary']
        : message.deliveredAt ? [CheckCheck, 'Delivered', 'text-text/45']
          : [Check, 'Sent', 'text-text/45'];
  return (
    <span className={`inline-flex shrink-0 ${tone}`} title={label}>
      <Icon size={size} strokeWidth={message.isRead ? 2.75 : 2.1} aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
};

const KIND_ICONS = { image: Camera, voice: Mic, document: FileText, deleted: Ban };

export const KindIcon = ({ kind, size = 15 }) => {
  const Icon = KIND_ICONS[kind];
  return Icon ? <Icon size={size} strokeWidth={2.1} className="shrink-0" aria-hidden="true" /> : null;
};
