import React from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import useAuthStore from '@/store/useAuthStore';
import { Loader, LogoMark } from '@/components/ui';
import { HOUSE_RULES } from '@/lib/marks';

export const AuthLayout = () => {
  const status = useAuthStore((s) => s.status);
  const mayHaveSession = useAuthStore((s) => s.mayHaveSession);
  const location = useLocation();

  if (status === 'checking' && mayHaveSession) return <Loader label="Restoring your session" />;
  if (status === 'authenticated') {
    // Back to the exact page somebody came from, filters and all.
    const from = location.state?.from;
    return <Navigate to={from ? `${from.pathname}${from.search || ''}` : '/debates'} replace />;
  }

  return (
    <div className="grid min-h-dvh grid-cols-1 lg:grid-cols-2">
      <aside className="on-primary hidden bg-primary p-12 text-background lg:flex lg:flex-col lg:justify-between xl:p-16">
        <Link to="/" className="w-fit rounded-control" aria-label="ForReal home">
          <LogoMark onPrimary size="3.5rem" />
        </Link>
        <p className="text-[clamp(2.5rem,4.2vw,4rem)] font-bold leading-[1.02] tracking-[-0.04em]">
          <span className="block">Don’t just post it.</span>
          <span className="block text-ivory">Defend it.</span>
        </p>
        <ul className="max-w-md space-y-3">
          {HOUSE_RULES.map(({ rule, detail }) => (
            <li key={rule} className="text-base text-background/80">
              <strong className="font-semibold text-background">{rule}</strong> {detail}
            </li>
          ))}
        </ul>
      </aside>

      <main className="flex min-h-dvh flex-col justify-center px-5 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-[23rem]">
          <Link to="/" className="mb-10 inline-block rounded-control lg:hidden" aria-label="ForReal home">
            <LogoMark size="3rem" />
          </Link>
          <Outlet />
        </div>
      </main>
    </div>
  );
};
