import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation } from 'react-router-dom';
import useAuthStore from '@/store/useAuthStore';
import { Button, FormAlert, Input } from '@/components/ui';
import { usePageTitle } from '@/hooks';
import { useSubmitState } from '@/hooks/useSubmitState';

export default function Login() {
  usePageTitle('Sign in');
  const login = useAuthStore((s) => s.login);
  const location = useLocation();
  const submit = useSubmitState();
  const [formError, setFormError] = useState('');
  const { register, handleSubmit, setError, formState: { errors } } = useForm({
    mode: 'onTouched',
    defaultValues: { username: '', password: '', rememberMe: true },
  });

  const onSubmit = async (data) => {
    setFormError('');
    try {
      await submit.run(() => login({ ...data, username: data.username.trim() }));
    } catch (error) {
      if (error.status === 401) {
        setError('password', { message: 'That username and password don’t match.' }, { shouldFocus: true });
      } else {
        setFormError(error.message);
      }
    }
  };

  return (
    <>
      <h1 className="text-3xl">Sign in</h1>
      <p className="mt-2 text-muted">
        {location.state?.from ? 'Sign in to see that page.' : 'Pick up the argument where you left it.'}
      </p>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-8 flex flex-col gap-5" noValidate>
        <Input
          label="Username or email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          error={errors.username?.message}
          {...register('username', { required: 'Enter your username or email.' })}
        />
        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password', { required: 'Enter your password.' })}
        />
        <label className="flex min-h-8 cursor-pointer items-center gap-2.5 text-base">
          <input type="checkbox" {...register('rememberMe')} />
          Keep me signed in for 30 days
        </label>
        <FormAlert>{formError}</FormAlert>
        <Button type="submit" size="lg" fullWidth state={submit.state} loadingLabel="Signing in" successLabel="Signed in">Sign in</Button>
      </form>

      <p className="mt-8 text-base text-muted">
        New to ForReal? <Link to="/register" state={location.state} className="link">Create an account</Link>
      </p>
    </>
  );
}
