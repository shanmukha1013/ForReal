import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import useAuthStore from '@/store/useAuthStore';
import { Button, FormAlert, Input } from '@/components/ui';
import { usePageTitle } from '@/hooks';
import { useSubmitState } from '@/hooks/useSubmitState';

export default function Register() {
  usePageTitle('Create account');
  const registerUser = useAuthStore((s) => s.register);
  const location = useLocation();
  const submit = useSubmitState();
  const [formError, setFormError] = useState('');
  const { register, handleSubmit, watch, setError, formState: { errors } } = useForm({
    mode: 'onTouched',
    defaultValues: { username: '', email: '', password: '', confirmPassword: '' },
  });
  const password = watch('password');

  const onSubmit = async ({ username, email, password: pw }) => {
    setFormError('');
    try {
      await submit.run(() => registerUser({ username: username.trim().toLowerCase(), email: email.trim(), password: pw }));
      toast.success(location.state?.from ? 'Your account is ready.' : 'Your account is ready. Pick a debate and take a side.');
    } catch (error) {
      if (/username/i.test(error.message)) setError('username', { message: error.message }, { shouldFocus: true });
      else if (/email/i.test(error.message)) setError('email', { message: error.message }, { shouldFocus: true });
      else setFormError(error.message);
    }
  };

  return (
    <>
      <h1 className="text-3xl">Create your account</h1>
      <p className="mt-2 text-muted">You need one to vote, argue and reply.</p>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-8 flex flex-col gap-5" noValidate>
        <Input
          label="Username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          hint="3–20 letters, numbers or underscores."
          error={errors.username?.message}
          {...register('username', {
            required: 'Choose a username.',
            pattern: { value: /^[a-zA-Z0-9_]{3,20}$/, message: 'Use 3–20 letters, numbers or underscores.' },
          })}
        />
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email', {
            required: 'Enter your email.',
            pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, message: 'Enter a valid email address.' },
          })}
        />
        <Input
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters."
          error={errors.password?.message}
          {...register('password', {
            required: 'Choose a password.',
            minLength: { value: 8, message: 'Use at least 8 characters.' },
            maxLength: { value: 128, message: 'Use at most 128 characters.' },
          })}
        />
        <Input
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword', {
            required: 'Type your password again.',
            validate: (value) => value === password || 'The passwords don’t match.',
          })}
        />
        <FormAlert>{formError}</FormAlert>
        <Button type="submit" size="lg" fullWidth state={submit.state} loadingLabel="Creating your account" successLabel="Account created">
          Create account
        </Button>
      </form>

      <p className="mt-8 text-base text-muted">
        Already have an account? <Link to="/login" state={location.state} className="link">Sign in</Link>
      </p>
    </>
  );
}
