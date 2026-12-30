import React from 'react';
import { Link } from 'react-router-dom';
import { Button, LogoMark } from '@/components/ui';
import { usePageTitle } from '@/hooks';

export default function NotFound() {
  usePageTitle('Page not found');
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-6 py-16">
      <Link to="/" className="w-fit rounded-control" aria-label="ForReal home"><LogoMark size="4.5rem" /></Link>
      <h1 className="mt-12 text-5xl sm:text-6xl">There’s nothing at this address.</h1>
      <p className="mt-4 max-w-md text-lg text-muted">
        The link may be mistyped, or the page may have been deleted by whoever made it.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Button to="/debates">Browse debates</Button>
        <Button to="/" variant="secondary">Go home</Button>
      </div>
    </main>
  );
}
