import { useCallback, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { chatService } from '@/services/chatService';
import { complaintService } from '@/services/complaintService';
import useAuthStore from '@/store/useAuthStore';
import { confirmAction } from '@/store/useConfirmStore';
import { forgetComplaints } from './complaintCache';

const MARKS = {
  support: { flag: 'isSupported', count: 'supportCount', send: complaintService.support },
  bookmark: { flag: 'isSaved', send: complaintService.bookmark },
  follow: { flag: 'isFollowing', send: complaintService.follow },
};

/*
 * What a reader can do with a complaint. `patch` shows a change, `onGone` is
 * told when a complaint leaves the page, `onBlocked` when a person was
 * blocked. The callbacks are stable, so rows only redraw when they change.
 */
export const useComplaintActions = ({ patch, onGone, onBlocked }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const latest = useRef({});
  latest.current = { patch, onGone, onBlocked, location };
  const wanted = useRef(new Map()); // what each switch should end up as

  const signIn = useCallback(() => navigate('/login', { state: { from: latest.current.location } }), [navigate]);
  const isGuest = () => useAuthStore.getState().status !== 'authenticated';

  // Switches answer at once. However fast somebody presses, one request runs
  // at a time and the last press counts.
  const toggle = useCallback(async (complaint, name) => {
    if (isGuest()) return signIn();
    const { flag, count, send } = MARKS[name];
    const id = complaint._id;
    const key = `${id}:${name}`;
    const show = (on, amount) => latest.current.patch(id, { [flag]: on, ...(count && { [count]: amount }) });
    const isOn = !complaint[flag];
    show(isOn, count && Math.max(0, complaint[count] + (isOn ? 1 : -1)));
    const isSending = wanted.current.has(key);
    wanted.current.set(key, isOn);
    if (isSending) return undefined;

    let known = { [flag]: complaint[flag], ...(count && { [count]: complaint[count] }) };
    try {
      while (wanted.current.get(key) !== known[flag]) {
        known = (await send(id, wanted.current.get(key))).data;
      }
      show(known[flag], known[count]);
      if (name === 'follow') toast.success(known[flag] ? 'You’ll hear when something changes.' : 'You no longer follow this complaint.');
    } catch (error) {
      show(known[flag], known[count]);
      toast.error(error.message);
    } finally {
      wanted.current.delete(key);
    }
    return undefined;
  }, [signIn]);

  const remove = useCallback(async (complaint) => {
    const ok = await confirmAction({
      title: 'Delete this complaint?',
      message: 'It goes for good, with its evidence, comments and history. To keep the record but stop the complaint, withdraw it instead.',
      confirmLabel: 'Delete complaint',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await complaintService.remove(complaint._id);
      forgetComplaints(complaint._id);
      latest.current.onGone?.(complaint._id);
      toast.success('Complaint deleted.');
    } catch (error) {
      toast.error(error.message);
    }
  }, []);

  const block = useCallback(async (person) => {
    const ok = await confirmAction({
      title: `Block @${person.username}?`,
      message: 'You won’t see complaints or comments under their name, and they can’t message you. You can undo this from your chat with them.',
      confirmLabel: 'Block',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await chatService.setBlocked(person._id, true);
      forgetComplaints();
      toast.success(`@${person.username} is blocked.`);
      latest.current.onBlocked?.(person);
    } catch (error) {
      toast.error(error.message);
    }
  }, []);

  return { toggle, remove, block, signIn };
};
