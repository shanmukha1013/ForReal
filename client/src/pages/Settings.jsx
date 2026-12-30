import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { Camera, LogOut } from 'lucide-react';
import toast from 'react-hot-toast';
import apiClient from '@/services/api';
import { dropCache } from '@/lib/cache';
import useAuthStore from '@/store/useAuthStore';
import { Avatar, Button, FormAlert, Input, Textarea } from '@/components/ui';
import { Page } from '@/layouts/Page';
import { usePageTitle } from '@/hooks';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useSubmitState } from '@/hooks/useSubmitState';

const Section = ({ title, description, children }) => (
  <section className="card p-4">
    <h2 className="text-[1.125rem]">{title}</h2>
    {description && <p className="mt-1 text-[0.9375rem] text-muted">{description}</p>}
    <div className="mt-4">{children}</div>
  </section>
);

const ProfileSection = () => {
  const user = useAuthStore((s) => s.user);
  const updateUser = useAuthStore((s) => s.updateUser);
  const [avatarFile, setAvatarFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const fileRef = useRef(null);
  const [formError, setFormError] = useState('');
  const submit = useSubmitState();
  const { register, handleSubmit, watch, reset, setError, formState: { errors, isDirty } } = useForm({
    mode: 'onTouched',
    defaultValues: {
      displayName: user?.profile?.displayName || '',
      username: user?.username || '',
      bio: user?.profile?.bio || '',
    },
  });
  const bio = watch('bio') || '';

  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  const pickAvatar = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) return toast.error('Use a JPG, PNG, WEBP or GIF image.');
    if (file.size > 5 * 1024 * 1024) return toast.error('Images must be under 5 MB.');
    setAvatarFile(file);
    setPreview(URL.createObjectURL(file));
    return undefined;
  };

  const save = async (values) => {
    let avatar = user?.profile?.avatar || '';
    if (avatarFile) {
      const form = new FormData();
      form.append('avatar', avatarFile);
      const res = await apiClient.post('/users/profile-picture', form);
      avatar = res.data.avatarUrl;
    }
    const res = await apiClient.put('/users/profile', {
      displayName: values.displayName.trim(),
      username: values.username.trim().toLowerCase(),
      bio: values.bio.trim(),
    });
    updateUser({ ...res.data, profile: { ...res.data.profile, avatar } });
    dropCache('profile');
    reset({ displayName: res.data.profile.displayName, username: res.data.username, bio: res.data.profile.bio });
    setAvatarFile(null);
  };

  const onSubmit = async (values) => {
    setFormError('');
    try {
      await submit.run(() => save(values));
    } catch (error) {
      if (/username/i.test(error.message)) setError('username', { message: error.message }, { shouldFocus: true });
      else setFormError(error.message);
    }
  };

  return (
    <Section title="Profile" description="This is shown next to everything you post.">
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
        <div className="flex items-center gap-5">
          <div className="relative">
            <Avatar src={preview || user?.profile?.avatar} username={user?.username} size="xl" />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="icon-button absolute -bottom-1 -right-2 !h-10 !w-10 !rounded-full border border-line-strong !bg-background hover:!bg-tint-strong"
              aria-label="Change profile photo"
            >
              <Camera size={18} strokeWidth={2} />
            </button>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={pickAvatar} />
          </div>
          <div className="text-[0.9375rem]">
            <p className="font-semibold">Profile photo</p>
            <p className="text-muted">JPG, PNG, WEBP or GIF, up to 5 MB.</p>
            {avatarFile && <p role="status" className="mt-1 font-medium text-primary">New photo chosen. Save your profile to use it.</p>}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Input
            label="Display name"
            maxLength={50}
            placeholder="How people see you"
            error={errors.displayName?.message}
            {...register('displayName', { maxLength: { value: 50, message: 'Keep it under 50 characters.' } })}
          />
          <Input
            label="Username"
            autoCapitalize="none"
            spellCheck={false}
            error={errors.username?.message}
            {...register('username', {
              required: 'Username is required.',
              pattern: { value: /^[a-zA-Z0-9_]{3,20}$/, message: 'Use 3–20 letters, numbers or underscores.' },
            })}
          />
        </div>
        <Textarea
          label="Bio"
          maxLength={280}
          rows={3}
          counter={`${bio.length}/280`}
          placeholder="What do you care about enough to argue over?"
          {...register('bio')}
        />
        <FormAlert>{formError}</FormAlert>
        <div>
          <Button type="submit" state={submit.state} loadingLabel="Saving" successLabel="Saved" disabled={!isDirty && !avatarFile}>Save profile</Button>
        </div>
      </form>
    </Section>
  );
};

const SecuritySection = () => {
  const [formError, setFormError] = useState('');
  const submit = useSubmitState();
  const { register, handleSubmit, watch, reset, setError, formState: { errors } } = useForm({
    mode: 'onTouched',
    defaultValues: { currentPassword: '', password: '', confirm: '' },
  });
  const password = watch('password');

  const onSubmit = async ({ currentPassword, password: next }) => {
    setFormError('');
    try {
      await submit.run(() => apiClient.put('/users/profile', { currentPassword, password: next }));
      reset();
    } catch (error) {
      if (/current password/i.test(error.message)) setError('currentPassword', { message: error.message }, { shouldFocus: true });
      else setFormError(error.message);
    }
  };

  return (
    <Section title="Password" description="You’ll need your current password to change it.">
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
        <Input
          label="Current password"
          type="password"
          autoComplete="current-password"
          error={errors.currentPassword?.message}
          {...register('currentPassword', { required: 'Enter your current password.' })}
        />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Input
            label="New password"
            type="password"
            autoComplete="new-password"
            hint="At least 8 characters."
            error={errors.password?.message}
            {...register('password', { required: 'Choose a new password.', minLength: { value: 8, message: 'Use at least 8 characters.' } })}
          />
          <Input
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            error={errors.confirm?.message}
            {...register('confirm', { validate: (v) => v === password || 'The passwords don’t match.' })}
          />
        </div>
        <FormAlert>{formError}</FormAlert>
        <div>
          <Button type="submit" variant="secondary" state={submit.state} loadingLabel="Updating" successLabel="Password updated">Update password</Button>
        </div>
      </form>
    </Section>
  );
};

export default function Settings() {
  usePageTitle('Settings');
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const [isLeaving, setIsLeaving] = useState(false);

  const signOut = async () => {
    setIsLeaving(true);
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <Page title="Settings" description="Your profile, your password and this device.">
      <div className="space-y-(--page-gap)">
        <ProfileSection />
        <SecuritySection />
        {!reducedMotion && (
          <Section title="Introduction">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[0.9375rem] text-muted">A ten-second film about what ForReal is for.</p>
              <Button to="/welcome?replay=1" variant="secondary" size="sm">Watch the intro</Button>
            </div>
          </Section>
        )}
        <Section title="Sign out">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[0.9375rem] text-muted">You’ll need your password to get back in on this device.</p>
            <Button variant="danger" size="sm" onClick={signOut} isLoading={isLeaving} loadingLabel="Signing out">
              <LogOut size={16} strokeWidth={2} aria-hidden="true" /> Sign out
            </Button>
          </div>
        </Section>
      </div>
    </Page>
  );
}
