import React, { useRef } from 'react';
import useConfirmStore from '@/store/useConfirmStore';
import { Modal } from './Modal';
import { Button } from './Button';

export const ConfirmHost = () => {
  const request = useConfirmStore((s) => s.request);
  const settle = useConfirmStore((s) => s.settle);

  // Keep the last question on screen while the dialog closes.
  const shownRef = useRef(null);
  if (request) shownRef.current = request;
  const shown = shownRef.current;

  return (
    <Modal
      isOpen={Boolean(request)}
      onClose={() => settle(false)}
      title={shown?.title || 'Are you sure?'}
      size="sm"
      labelledBy="confirm-title"
      footer={(
        <>
          <Button variant="secondary" data-autofocus onClick={() => settle(false)}>{shown?.cancelLabel || 'Cancel'}</Button>
          <Button variant={shown?.tone === 'danger' ? 'danger' : 'primary'} onClick={() => settle(true)}>
            {shown?.confirmLabel || 'Confirm'}
          </Button>
        </>
      )}
    >
      <p className="text-pretty text-[0.9375rem] text-muted">{shown?.message}</p>
    </Modal>
  );
};
