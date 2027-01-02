import React from 'react';
import { Link } from 'react-router-dom';
import { COMPLAINT_STATUS, categoryOf } from '@/lib/complaints';

const SHAPE = 'inline-flex h-7 max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-chip border px-2.5 text-sm font-semibold';

// Both badges lead to more of the same, where a link makes sense.
const Badge = ({ to, icon: Icon, className, children }) => {
  const content = <><Icon size={15} aria-hidden="true" /><span className="truncate">{children}</span></>;
  return to
    ? <Link to={to} className={`${SHAPE} transition-colors duration-(--dur-state) ${className}`}>{content}</Link>
    : <span className={`${SHAPE} ${className}`}>{content}</span>;
};

export const ComplaintStatus = ({ status, isLink = false }) => {
  const { label, icon, tone } = COMPLAINT_STATUS[status] || COMPLAINT_STATUS.OPEN;
  return <Badge to={isLink ? `/complaints?status=${status}` : undefined} icon={icon} className={tone}>{label}</Badge>;
};

export const CategoryBadge = ({ category, isLink = false }) => {
  const { label, icon, id } = categoryOf(category);
  return (
    <Badge
      to={isLink ? `/complaints?category=${id}` : undefined}
      icon={icon}
      className={`border-line bg-background text-text ${isLink ? 'hover:border-primary hover:text-primary' : ''}`}
    >
      {label}
    </Badge>
  );
};
