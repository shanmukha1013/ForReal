import { Bell, Compass, Megaphone, MessageCircle, Newspaper, Scale, User } from 'lucide-react';
import { complaintListQuery, contactsQuery, debateListQuery, notificationsQuery, prefetch } from '@/lib/queries';

// The app's destinations, in order. The side menu and the phone tab bar both
// read this list. `also` names pages that belong to an item without sharing
// its address; `badge` names an unread count. Five tabs fit on a phone, where
// `short` is the label: what is `onTop` there is reached from the top bar.
const ITEMS = [
  { to: '/debates', icon: Scale, label: 'Debates', warm: () => prefetch(debateListQuery()) },
  { to: '/home', also: '/talks/', icon: Newspaper, label: 'Feed' },
  { to: '/complaints', icon: Megaphone, label: 'Complaint Box', short: 'Complaints', warm: () => prefetch(complaintListQuery()) },
  { to: '/explore', icon: Compass, label: 'Explore' },
  { to: '/messages', icon: MessageCircle, label: 'Messages', needsAccount: true, badge: 'chats', warm: () => prefetch(contactsQuery()) },
  { to: '/notifications', icon: Bell, label: 'Notifications', needsAccount: true, onTop: true, badge: 'notifications', warm: () => prefetch(notificationsQuery()) },
];

export const navItems = (username) => (username
  ? [...ITEMS, { to: `/profile/${username}`, icon: User, label: 'Profile', onTop: true }]
  : ITEMS.filter((item) => !item.needsAccount));

// Complaints can be read without an account, so that a shared link opens for
// everybody. Every other page inside the frame needs one.
export const isOpenToAll = (pathname) => /^\/complaints(\/[a-f0-9]{24})?\/?$/.test(pathname);

export const isCurrent = ({ to, also }, pathname) =>
  pathname === to || pathname.startsWith(`${to}/`) || Boolean(also && pathname.startsWith(also));
