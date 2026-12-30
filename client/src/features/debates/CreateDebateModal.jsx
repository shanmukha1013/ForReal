import React, { useEffect, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { Plus, X } from 'lucide-react';
import { debateService } from '@/services/debateService';
import { dropCache } from '@/lib/cache';
import { Button, FormAlert, Input, Modal, Select, Textarea } from '@/components/ui';
import { useSubmitState } from '@/hooks/useSubmitState';
import { CATEGORIES, DURATIONS } from '@/lib/constants';
import { sideTone } from '@/lib/sides';

const defaults = {
  title: '',
  description: '',
  category: 'Technology',
  durationMinutes: 1440,
  evidenceRequired: false,
  options: [{ label: 'For' }, { label: 'Against' }],
};

const SIDE_NAMES = ['First side', 'Second side', 'Third side', 'Fourth side'];

// `draft` ({ title, category }) fills in the start of the form.
export const CreateDebateModal = ({ isOpen, onClose, draft }) => {
  const navigate = useNavigate();
  const [formError, setFormError] = useState('');
  const { state, run, isBusy } = useSubmitState();
  const { register, control, handleSubmit, reset, watch, formState: { errors } } = useForm({ mode: 'onTouched', defaultValues: defaults });
  const { fields, append, remove } = useFieldArray({ control, name: 'options' });
  useEffect(() => {
    if (isOpen && draft?.title) reset({ ...defaults, title: draft.title, category: draft.category || defaults.category });
  }, [isOpen, draft, reset]);
  const title = watch('title') || '';
  const description = watch('description') || '';

  const close = () => {
    if (isBusy) return;
    setFormError('');
    onClose();
  };

  const onSubmit = async (data) => {
    setFormError('');
    try {
      const res = await run(() => debateService.create({
        ...data,
        title: data.title.trim(),
        description: data.description.trim(),
        durationMinutes: Number(data.durationMinutes),
        options: data.options.map((o) => ({ label: o.label.trim() })),
      }));
      if (!res) return;
      dropCache('debates');
      reset(defaults);
      navigate(`/debates/${res.data._id}`);
    } catch (error) {
      setFormError(error.message);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      title="Open a debate"
      description="Ask one clear question. People will vote and argue until the time you set."
      size="lg"
      footer={(
        <>
          <Button variant="ghost" onClick={close} disabled={isBusy}>Cancel</Button>
          <Button type="submit" form="create-debate" state={state} loadingLabel="Opening" successLabel="Opened">Open debate</Button>
        </>
      )}
    >
      <form id="create-debate" onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
        <Input
          label="The question"
          placeholder="Should social media hide public like counts?"
          counter={`${title.length}/200`}
          maxLength={200}
          error={errors.title?.message}
          {...register('title', {
            required: 'Write the question you want people to debate.',
            validate: (v) => v.trim().length >= 8 || 'Make the question at least 8 characters.',
          })}
        />
        <Textarea
          label="Context"
          placeholder="Why does this matter? What should a good argument cover?"
          counter={`${description.length}/2000`}
          maxLength={2000}
          rows={3}
          error={errors.description?.message}
          {...register('description', {
            required: 'Give people some context.',
            validate: (v) => v.trim().length > 0 || 'Give people some context.',
          })}
        />

        <fieldset>
          <legend className="text-sm font-semibold">Sides</legend>
          <p className="mt-0.5 text-sm text-muted">Rename them if “For” and “Against” don’t fit your question.</p>
          <div className="mt-3 flex flex-col gap-2.5">
            {fields.map((field, index) => (
              <div key={field.id} className="flex items-start gap-2.5">
                <span className={`mt-3.5 h-5 w-5 shrink-0 rounded-chip border border-primary ${sideTone(index).fill}`} aria-hidden="true" />
                <Input
                  aria-label={SIDE_NAMES[index]}
                  placeholder="Another position"
                  maxLength={80}
                  wrapperClassName="flex-1"
                  error={errors.options?.[index]?.label?.message}
                  {...register(`options.${index}.label`, {
                    validate: (v, all) => {
                      const value = v.trim();
                      if (!value) return 'Name this side.';
                      const dupes = all.options.filter((o) => o.label.trim().toLowerCase() === value.toLowerCase());
                      return dupes.length === 1 || 'Each side needs a different name.';
                    },
                  })}
                />
                {index >= 2 && (
                  <button type="button" onClick={() => remove(index)} className="icon-button mt-1" aria-label={`Remove the ${SIDE_NAMES[index].toLowerCase()}`}>
                    <X size={18} strokeWidth={2.25} />
                  </button>
                )}
              </div>
            ))}
          </div>
          {fields.length < 4 && (
            <button type="button" onClick={() => append({ label: '' })} className="action mt-2 !px-2 !text-primary">
              <Plus size={17} strokeWidth={2.25} aria-hidden="true" /> Add another side
            </button>
          )}
        </fieldset>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select label="Topic" {...register('category')}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
          <Select label="Runs for" {...register('durationMinutes', { valueAsNumber: true })}>
            {DURATIONS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
          </Select>
        </div>

        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" className="mt-0.5" {...register('evidenceRequired')} />
          <span>
            <span className="block text-[0.9375rem] font-semibold">Require a source</span>
            <span className="block text-sm text-muted">Nobody can post an argument without a link that backs it up. Replies don’t need one.</span>
          </span>
        </label>

        <FormAlert>{formError}</FormAlert>
      </form>
    </Modal>
  );
};
