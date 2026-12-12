import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, ArrowLeft, ArrowRight } from 'lucide-react';
import { ApiError, apiRequest } from '../lib/api.ts';
import { animateHero } from '../lib/motion.ts';
import type { UserDto } from '../types/api.ts';

const registerSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

type RegisterForm = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const pageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => animateHero(pageRef.current), []);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
  });

  async function onSubmit(data: RegisterForm) {
    setServerError(null);
    try {
      await apiRequest<UserDto>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      navigate('/login', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setServerError(err.message);
      } else {
        setServerError('Unable to register right now.');
      }
    }
  }

  return (
    <div ref={pageRef} className="max-w-md mx-auto pt-4">
      <Link
        data-anim="hero"
        to="/"
        className="inline-flex items-center gap-1.5 text-sm text-text-dim hover:text-text mb-6 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to events
      </Link>
      <div data-anim="hero" className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-accent mb-2">
          Join the Front Row
        </p>
        <h1 className="font-display text-4xl font-bold tracking-tight leading-[0.95]">
          Create your account
        </h1>
        <p className="text-text-dim mt-2 text-sm leading-relaxed">
          Reserve seats in seconds with live availability updates.
        </p>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="ticket p-6 sm:p-8 space-y-5"
        noValidate
      >
        {serverError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3.5 rounded-input bg-stop/10 border border-stop/40 text-stop text-sm"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{serverError}</span>
          </div>
        )}

        <div>
          <label htmlFor="register-email" className="block text-sm font-medium mb-1.5">
            Email
          </label>
          <input
            id="register-email"
            type="email"
            autoComplete="email"
            {...register('email')}
            className="w-full px-3.5 py-2.5 rounded-input bg-surface-2 border border-line text-text placeholder:text-text-dim"
            placeholder="you@example.com"
          />
          {errors.email && (
            <p className="text-stop text-xs mt-1.5">{errors.email.message}</p>
          )}
        </div>

        <div>
          <label htmlFor="register-password" className="block text-sm font-medium mb-1.5">
            Password
          </label>
          <input
            id="register-password"
            type="password"
            autoComplete="new-password"
            {...register('password')}
            className="w-full px-3.5 py-2.5 rounded-input bg-surface-2 border border-line text-text"
            placeholder="At least 8 characters"
          />
          {errors.password && (
            <p className="text-stop text-xs mt-1.5">{errors.password.message}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-input bg-accent text-accent-ink font-semibold hover:brightness-110 transition disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <span>{isSubmitting ? 'Creating account…' : 'Create account'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>

        <p className="text-sm text-text-dim text-center pt-2 border-t border-dashed border-line">
          Already have an account?{' '}
          <Link to="/login" className="text-text font-medium underline underline-offset-4">
            Sign in
          </Link>
        </p>
      </form>
    </div>
  );
}
