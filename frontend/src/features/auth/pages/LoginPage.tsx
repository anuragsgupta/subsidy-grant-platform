import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CircleCheck,
  FileCheck2,
  Landmark,
  Loader2,
  LockKeyhole,
  ShieldCheck,
  UserRound,
  WalletCards,
} from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '../../../components/ui/input';
import { Label } from '../../../components/ui/label';
import { Button } from '../../../components/ui/button';
import { PasswordInput } from '../components/PasswordInput';
import { loginSchema } from '../schemas/login.schema';
import { useAuth } from '../hooks/useAuth';
import { authService } from '../../../services/auth.service';
import { ApiError } from '../../../services/api-client';
import { ROLE_DEFAULT_ROUTES } from '../../../types/auth';
import type { LoginFormValues } from '../../../types/auth';
import type { LocationState } from './types';

export default function LoginPage() {
  const { login, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const from = (location.state as LocationState | null)?.from?.pathname ?? null;

  // Redirect already-authenticated users away from /login
  useEffect(() => {
    if (isAuthenticated) {
      navigate(from ?? '/', { replace: true });
    }
  }, [isAuthenticated, from, navigate]);

  const {
    register: registerField,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: '', password: '' },
  });

  async function onSubmit(data: LoginFormValues) {
    setSubmitError(null);
    try {
      const token = await authService.login(data);
      const user = await login(token);
      const destination = from ?? ROLE_DEFAULT_ROUTES[user.role] ?? '/';
      toast.success('Login successful');
      navigate(destination, { replace: true });
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Unable to connect to the server. Please try again.';
      setSubmitError(message);
    }
  }

  return (
    <main className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-page-bg px-4 py-8 sm:px-6 lg:py-12">
      <div aria-hidden="true" className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-gov-blue/5 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 -left-32 h-96 w-96 rounded-full bg-teal-accent/10 blur-3xl" />

      <div className="grid w-full max-w-6xl overflow-hidden rounded-3xl bg-white shadow-[0_24px_80px_-24px_rgba(18,48,74,0.28)] lg:grid-cols-[1.05fr_0.95fr]">
        <section className="relative isolate overflow-hidden bg-primary-navy px-7 py-9 text-white sm:px-10 sm:py-12 lg:flex lg:min-h-[680px] lg:flex-col lg:justify-between lg:px-12 lg:py-12">
          <div aria-hidden="true" className="pointer-events-none absolute -right-28 -top-24 -z-10 h-80 w-80 rounded-full border border-white/10" />
          <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-12 -z-10 h-56 w-56 rounded-full border border-white/10" />

          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/15">
                <Landmark aria-hidden="true" size={25} strokeWidth={1.7} />
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.16em] text-white/65">Government of India</p>
                <p className="mt-1 text-sm font-semibold tracking-wide">Ministry of Finance</p>
              </div>
            </div>

            <div className="mt-10 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-white/80">
              <ShieldCheck aria-hidden="true" size={14} />
              Government services portal
            </div>

            <h1 className="mt-6 max-w-lg text-3xl font-semibold leading-tight tracking-tight sm:text-4xl lg:text-[2.75rem]">
              Support that reaches you.
            </h1>
            <p className="mt-4 max-w-md text-sm leading-6 text-white/70 sm:text-base sm:leading-7">
              Explore public assistance schemes, manage your applications, and keep track of every step in one place.
            </p>

            <div className="mt-9 space-y-5">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-teal-200">
                  <CircleCheck aria-hidden="true" size={17} />
                </span>
                <div>
                  <p className="text-sm font-medium">Find support that fits</p>
                  <p className="mt-1 text-xs leading-5 text-white/60">Review schemes and your eligibility in one place.</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-teal-200">
                  <FileCheck2 aria-hidden="true" size={17} />
                </span>
                <div>
                  <p className="text-sm font-medium">Stay on top of applications</p>
                  <p className="mt-1 text-xs leading-5 text-white/60">See reviews, updates, and next steps as they happen.</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-teal-200">
                  <WalletCards aria-hidden="true" size={17} />
                </span>
                <div>
                  <p className="text-sm font-medium">Track your disbursements</p>
                  <p className="mt-1 text-xs leading-5 text-white/60">Follow payment progress from schedule to release.</p>
                </div>
              </div>
            </div>
          </div>

          <p className="mt-10 text-xs text-white/45">Government Subsidy &amp; Disbursement Tracking System</p>
        </section>

        <section className="flex items-center px-6 py-9 sm:px-10 sm:py-12 lg:px-12 lg:py-14">
          <div className="mx-auto w-full max-w-md">
            <div className="mb-8">
              <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-gov-blue ring-1 ring-blue-100">
                <LockKeyhole aria-hidden="true" size={20} />
              </div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gov-blue">GSDTS Portal</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-text-primary sm:text-3xl">Welcome back</h2>
              <p className="mt-2 text-sm leading-6 text-text-secondary">Sign in to continue to your secure account.</p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
              <div className="space-y-2">
                <Label htmlFor="username" className="text-sm font-medium text-text-primary">Username</Label>
                <div className="relative">
                  <UserRound aria-hidden="true" size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <Input
                    id="username"
                    type="text"
                    autoComplete="username"
                    placeholder="Enter your username"
                    aria-invalid={!!errors.username}
                    className="h-12 rounded-xl border-slate-200 bg-slate-50 pl-10 shadow-none placeholder:text-slate-400 focus-visible:border-gov-blue focus-visible:ring-gov-blue/20"
                    {...registerField('username')}
                  />
                </div>
                {errors.username && (
                  <p className="text-sm text-red-600" role="alert">{errors.username.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="password" className="text-sm font-medium text-text-primary">Password</Label>
                <div className="relative">
                  <LockKeyhole aria-hidden="true" size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <PasswordInput
                    id="password"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    aria-invalid={!!errors.password}
                    className="h-12 rounded-xl border-slate-200 bg-slate-50 pl-10 pr-10 shadow-none placeholder:text-slate-400 focus-visible:border-gov-blue focus-visible:ring-gov-blue/20"
                    {...registerField('password')}
                  />
                </div>
                {errors.password && (
                  <p className="text-sm text-red-600" role="alert">{errors.password.message}</p>
                )}
              </div>

              {submitError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3" role="alert">
                  <p className="text-sm text-red-700">{submitError}</p>
                </div>
              )}

              <Button
                type="submit"
                className="h-12 w-full rounded-xl bg-gov-blue text-sm font-semibold text-white shadow-sm transition hover:bg-secondary-blue focus-visible:ring-gov-blue"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Signing in…
                  </>
                ) : (
                  <>
                    Sign in to your account
                    <ArrowRight size={16} />
                  </>
                )}
              </Button>

              <div className="rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3.5 text-sm text-blue-950">
                <p className="font-semibold">Demo beneficiary account</p>
                <p className="mt-1.5 text-blue-900/80">Username: <code className="rounded bg-white/80 px-1 py-0.5 font-mono text-xs">beneficiary</code></p>
                <p className="mt-1 text-blue-900/80">Password: <code className="rounded bg-white/80 px-1 py-0.5 font-mono text-xs">Beneficiary123</code></p>
              </div>

              <p className="pt-1 text-center text-sm text-text-secondary">
                New beneficiary?{' '}
                <Link to="/register" className="font-semibold text-gov-blue underline-offset-4 hover:underline">
                  Create an account
                </Link>
              </p>
            </form>

            <div className="mt-8 flex items-center justify-center gap-2 border-t border-slate-100 pt-5 text-xs text-text-secondary">
              <ShieldCheck aria-hidden="true" size={15} className="text-status-green" />
              Your account is protected with secure sign-in
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
