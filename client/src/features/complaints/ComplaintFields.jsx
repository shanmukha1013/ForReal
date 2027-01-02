import React, { useId } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Input, Textarea } from '@/components/ui';
import { COMPLAINT_CATEGORIES, COMPLAINT_LIMITS } from '@/lib/complaints';

const lengthOf = ([min, max], name) => (value) => {
  const { length } = value.trim();
  if (length < min) return `${name} needs at least ${min} characters.`;
  return length <= max || `${name} can have up to ${max} characters.`;
};

const Places = ({ id, names }) => <datalist id={id}>{names.map((name) => <option key={name} value={name} />)}</datalist>;
const unique = (places, key) => [...new Set(places.map((p) => p[key]).filter(Boolean))];

// What a complaint says and where it happened: the same fields when it is
// raised and when it is corrected. `form` comes from useForm(), `places` are
// the ones that are in use already.
export const ComplaintFields = ({ form, places = [] }) => {
  const id = useId();
  const { register, watch, formState: { errors } } = form;
  const [title, description] = watch(['title', 'description']);
  const { title: titleLimits, description: descriptionLimits, place } = COMPLAINT_LIMITS;
  const placeRules = { maxLength: { value: place, message: `Use up to ${place} characters here.` } };

  return (
    <>
      <Input
        label="In one line: what is wrong?"
        placeholder="Streetlights out on Tank Bund Road since October"
        counter={`${title.length}/${titleLimits[1]}`}
        maxLength={titleLimits[1]}
        autoComplete="off"
        error={errors.title?.message}
        {...register('title', { validate: lengthOf(titleLimits, 'The title') })}
      />

      <fieldset aria-describedby={errors.category ? `${id}-category` : undefined}>
        <legend className="text-sm font-semibold">Category</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {COMPLAINT_CATEGORIES.map(({ id: value, label, icon: Icon }) => (
            <label key={value} className="chip relative cursor-pointer gap-1.5">
              <input type="radio" value={value} className="sr-only" {...register('category', { required: 'Choose a category.' })} />
              <Icon size={16} aria-hidden="true" /> {label}
            </label>
          ))}
        </div>
        {errors.category && (
          <p id={`${id}-category`} role="alert" className="mt-1.5 flex animate-fade items-start gap-1.5 text-sm font-medium">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" /> {errors.category.message}
          </p>
        )}
      </fieldset>

      <Textarea
        label="What happened?"
        placeholder={'What did you see, where and when?\nWhy does it matter to others?\nWhat would put it right?'}
        hint="Say what you saw yourself. Leave out phone numbers, home addresses and the names of private people."
        counter={`${description.length}/${descriptionLimits[1]}`}
        maxLength={descriptionLimits[1]}
        rows={6}
        className="min-h-36"
        error={errors.description?.message}
        {...register('description', { validate: lengthOf(descriptionLimits, 'The description') })}
      />

      <fieldset>
        <legend className="text-sm font-semibold">Where? <span className="font-normal text-muted">(optional)</span></legend>
        <div className="mt-2 grid gap-3 sm:grid-cols-3">
          <Input aria-label="Area or locality" placeholder="Area or locality" maxLength={place} autoComplete="off" error={errors.area?.message} {...register('area', placeRules)} />
          <Input aria-label="City" placeholder="City" maxLength={place} autoComplete="off" list={`${id}-cities`} error={errors.city?.message} {...register('city', placeRules)} />
          <Input aria-label="State" placeholder="State" maxLength={place} autoComplete="off" list={`${id}-states`} error={errors.state?.message} {...register('state', placeRules)} />
        </div>
        <Places id={`${id}-cities`} names={unique(places, 'city')} />
        <Places id={`${id}-states`} names={unique(places, 'state')} />
        <p className="mt-1.5 text-sm text-muted">Enough for others nearby to recognise the place. Never a home address.</p>
      </fieldset>
    </>
  );
};
