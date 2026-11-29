'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Loader2, TreePine } from 'lucide-react';
import { getSupabase } from '@/lib/supabase';
import { SupabaseContext } from './SupabaseProvider';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { PasswordInput } from './PasswordInput';
import { Label } from './ui/label';

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-[100dvh] w-full items-center justify-center bg-gradient-to-br from-primary/15 via-background to-sky-500/10 p-4">
      <div className="w-full max-w-md rounded-2xl border border-border/70 bg-card/95 p-6 shadow-xl backdrop-blur sm:p-8">{children}</div>
    </main>
  );
}

function SetupScreen() {
  return (
    <Shell>
      <div className="mb-3 flex items-center gap-2 text-lg font-semibold">
        <TreePine className="h-5 w-5 text-primary" /> Connect Supabase
      </div>
      <p className="text-sm text-muted-foreground">
        This app stores your family tree in Supabase so it syncs across your devices. Add these two environment
        variables (Vercel: Project Settings &rarr; Environment Variables, or <code>.env.local</code> locally), then
        redeploy:
      </p>
      <pre className="mt-3 overflow-x-auto rounded-md bg-muted p-3 text-xs">
        {`NEXT_PUBLIC_SUPABASE_URL\nNEXT_PUBLIC_SUPABASE_ANON_KEY`}
      </pre>
      <p className="mt-3 text-xs text-muted-foreground">
        Both are in Supabase &rarr; Project Settings &rarr; API. Also run <code>supabase/schema.sql</code> once in the
        SQL Editor. See the README for the full steps.
      </p>
    </Shell>
  );
}

function AuthForm({ onDone }: { onDone: () => void }) {
  const supabase = getSupabase()!;
  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    if (mode === 'forgot') {
      setBusy(true);
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
      setBusy(false);
      if (error) setError(error.message);
      else setInfo('If that email has an account, a password reset link is on its way. Check your inbox (and spam).');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) setError(error.message);
        else onDone();
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) setError(error.message);
        else if (!data.session) setInfo('Account created. Check your email to confirm it, then sign in.');
        else onDone();
      }
    } catch {
      setError('Could not reach the server. Check your internet connection.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell>
      <div className="mb-1 flex items-center gap-2 text-lg font-semibold">
        <TreePine className="h-5 w-5 text-primary" /> Family Tree
      </div>
      <p className="mb-4 text-sm text-muted-foreground">
        {mode === 'signin'
          ? 'Sign in to open your family tree on any device.'
          : mode === 'signup'
            ? 'Create an account. Use the same login on your phone and laptop to see the same tree.'
            : 'Enter your email and we will send you a link to reset your password.'}
      </p>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        {mode !== 'forgot' && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">Password</Label>
              {mode === 'signin' && (
                <button type="button" className="text-xs text-primary hover:underline" onClick={() => { setMode('forgot'); setError(''); setInfo(''); }}>
                  Forgot password?
                </button>
              )}
            </div>
            <PasswordInput
              id="password"
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
        {info && <p className="text-sm text-emerald-600 dark:text-emerald-400">{info}</p>}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send reset link'}
        </Button>
      </form>
      <button
        type="button"
        className="mt-4 w-full text-center text-sm text-primary hover:underline"
        onClick={() => {
          setMode(mode === 'signup' || mode === 'forgot' ? 'signin' : 'signup');
          setError('');
          setInfo('');
        }}
      >
        {mode === 'signin' ? 'New here? Create an account' : mode === 'signup' ? 'Already have an account? Sign in' : 'Back to sign in'}
      </button>
    </Shell>
  );
}

function ResetPasswordForm({ onDone }: { onDone: () => void }) {
  const supabase = getSupabase()!;
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 6) return setError('Password must be at least 6 characters.');
    if (password !== confirm) return setError('The two passwords do not match.');
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setError(error.message);
    else onDone();
  }

  return (
    <Shell>
      <div className="mb-1 flex items-center gap-2 text-lg font-semibold">
        <TreePine className="h-5 w-5 text-primary" /> Choose a new password
      </div>
      <p className="mb-4 text-sm text-muted-foreground">You opened a password reset link. Set a new password to continue.</p>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="new-password">New password</Label>
          <PasswordInput id="new-password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirm-password">Confirm password</Label>
          <PasswordInput id="confirm-password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save new password
        </Button>
      </form>
    </Shell>
  );
}

/** Shows setup / login screens until there is a Supabase session, then renders the app. */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => getSupabase(), []);
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [recovering, setRecovering] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      setSession(next);
      setReady(true);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [supabase]);

  const signOut = useCallback(async () => {
    await supabase?.auth.signOut();
  }, [supabase]);

  if (!supabase) return <SetupScreen />;

  if (!ready) {
    return (
      <main className="flex h-[100dvh] w-screen items-center justify-center bg-background">
        <div className="flex items-center gap-2 text-muted-foreground">
          <TreePine className="h-5 w-5 animate-pulse" /> Loading...
        </div>
      </main>
    );
  }

  if (session && recovering) return <ResetPasswordForm onDone={() => setRecovering(false)} />;
  if (!session) return <AuthForm onDone={() => undefined} />;

  return (
    <SupabaseContext.Provider value={{ supabase, user: session.user, signOut }}>
      {children}
    </SupabaseContext.Provider>
  );
}
