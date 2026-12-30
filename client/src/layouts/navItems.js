import { Bell, Compass, MessageCircle, Newspaper, Scale, User } from 'lucide-react';
import { contactsQuery, debateListQuery, notificationsQuery, prefetch } from '@/lib/queries';

// The app's destinations, in order. The side menu and the phone tab bar both
// read this list. `also` names pages that belong to an item without sharing
// its address; `badge` names an unread count.
export const navItems = (username) => [
  { to: '/debates', icon: Scale, label: 'Debates', warm: () => prefetch(debateListQuery()) },
  { to: '/home', also: '/talks/', icon: Newspaper, label: 'Feed' },
  { to: '/explore', icon: Compass, label: 'Explore' },
  { to: '/messages', icon: MessageCircle, label: 'Messages', badge: 'chats', warm: () => prefetch(contactsQuery()) },
  { to: '/notifications', icon: Bell, label: 'Notifications', badge: 'notifications', warm: () => prefetch(notificationsQuery()) },
  { to: `/profile/${username}`, icon: User, label: 'Profile' },
];

export const isCurrent = ({ to, also }, pathname) =>
  pathname === to || pathname.startsWith(`${to}/`) || Boolean(also && pathname.startsWith(also));
