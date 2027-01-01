import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import BrandMark from '../components/Brand';
import { Banner, Field, Spinner } from '../components/ui';
import { login, requestPasswordReset, lockoutState, LOCKOUT_MS, MAX_ATTEMPTS } from '../services/authService';
import { useNow } from '../lib/useNow';

export default function Login() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [errorCode, setErrorCode] = useState(null);
    const [mode, setMode] = useState('signin');  // 'signin' | 'reset'
    const [showPassword, setShowPassword] = useState(false);
    const navigate = useNavigate();

    useEffect(() => { document.title = 'Sign in | FirstCabs Admin'; }, []);

    // Ticks, so the wait counts down and the button comes back by itself. The
    // clock runs a few seconds behind, hence the cap.
    const now = useNow();
    const lock = lockoutState(email);
    const wait = Math.max(1, Math.ceil(Math.min(lock.until - now, LOCKOUT_MS) / 60_000));

    const handleLogin = async (e) => {
        e.preventDefault();
        setError(null);
        setErrorCode(null);
        setLoading(true);
        try {
            await login(email, password);
            toast.success('Signed in');
            navigate('/dashboard');
        } catch (err) {
            // One message for a wrong email and a wrong password alike, so the
            // form cannot be used to discover which addresses are registered.
            setError(err.message);
            setErrorCode(err.firebaseCode ?? null);
            setPassword('');
        } finally {
            setLoading(false);
        }
    };

    const handleReset = async (e) => {
        e.preventDefault();
        setError(null);
        setLoading(true);
        try {
            await requestPasswordReset(email);
            toast.success('If that address has an account, a reset link is on its way');
            setMode('signin');
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const signingIn = mode === 'signin';
    const lockedOut = signingIn && lock.locked;
    const switchTo = (next) => { setMode(next); setError(null); };

    return (
        <div className="canvas grid min-h-dvh lg:grid-cols-[minmax(0,4fr)_minmax(0,5fr)]">
            <aside className="relative hidden flex-col justify-between streets overflow-hidden p-12 pb-24 lg:flex">
                <p className="flex items-center gap-3 text-xl font-semibold text-white"><BrandMark size={40} /> FirstCabs</p>
                <div className="max-w-lg">
                    <p className="text-hero font-semibold text-balance text-white">The control room for every ride, driver and rupee.</p>
                    <p className="mt-4 text-md text-nav-fg">Live rides, driver approvals, safety alerts and wallets in one place.</p>
                </div>
                <span aria-hidden="true" />
                <div aria-hidden="true" className="checker absolute inset-x-0 bottom-0 h-7" />
            </aside>

            <main className="flex flex-col justify-center px-4 py-10 sm:px-10">
                <div className="card mx-auto w-full max-w-md p-6 sm:p-8">
                    <p className="mb-10 flex items-center gap-2.5 text-lg font-semibold text-fg lg:hidden">
                        <BrandMark size={36} /> FirstCabs <span className="text-sm font-normal text-fg-3">Admin</span>
                    </p>

                    <h1 className="text-2xl font-semibold text-fg">{signingIn ? 'Sign in' : 'Reset your password'}</h1>
                    <p className="mt-1 mb-6 text-fg-2">
                        {signingIn ? 'Authorised staff only. Every sign-in is recorded.' : 'We will email you a link to choose a new password.'}
                    </p>

                    {lockedOut ? (
                        <Banner tone="danger" className="mb-6">
                            Too many failed attempts for this address. Try again in {wait} {wait === 1 ? 'minute' : 'minutes'}.
                        </Banner>
                    ) : error && (
                        <Banner tone="danger" className="mb-6">
                            {error}
                            {errorCode && signingIn && <span className="mt-1 block font-mono text-xs text-fg-3">{errorCode}</span>}
                        </Banner>
                    )}
                    {signingIn && lock.remaining < MAX_ATTEMPTS && lock.remaining > 0 && (
                        <p className="mb-6 text-sm text-warn">
                            {lock.remaining} {lock.remaining === 1 ? 'attempt' : 'attempts'} left before this address is locked out.
                        </p>
                    )}

                    <form onSubmit={signingIn ? handleLogin : handleReset} className="flex flex-col gap-6">
                        <Field label="Email address" htmlFor="login-email">
                            <div className="relative">
                                <Mail className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-fg-3" aria-hidden="true" />
                                <input
                                    id="login-email" type="email" autoComplete="username" className="field h-12 pl-10"
                                    placeholder="you@firstcabs.com" value={email}
                                    onChange={(e) => setEmail(e.target.value)} required
                                />
                            </div>
                        </Field>

                        {signingIn && (
                            <Field label="Password" htmlFor="login-password">
                                <div className="relative">
                                    <Lock className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-fg-3" aria-hidden="true" />
                                    <input
                                        id="login-password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" className="field h-12 px-10"
                                        value={password} onChange={(e) => setPassword(e.target.value)} required
                                    />
                                    <button
                                        type="button" onClick={() => setShowPassword((shown) => !shown)} aria-pressed={showPassword} aria-label="Show password"
                                        className="absolute top-1/2 right-1.5 grid size-9 -translate-y-1/2 place-items-center rounded-md text-fg-3 hover:bg-raised hover:text-fg"
                                    >
                                        {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                                    </button>
                                </div>
                            </Field>
                        )}

                        <button type="submit" disabled={loading || lockedOut} className="btn btn-primary btn-lg w-full">
                            {loading && <Spinner />}
                            {loading ? (signingIn ? 'Signing in…' : 'Sending…') : (signingIn ? 'Sign in' : 'Send reset link')}
                        </button>
                    </form>

                    <p className="mt-6 text-center">
                        {signingIn
                            ? <button type="button" onClick={() => switchTo('reset')} className="link text-sm">Forgot your password?</button>
                            : <button type="button" onClick={() => switchTo('signin')} className="link inline-flex items-center gap-1.5 text-sm"><ArrowLeft className="size-4" aria-hidden="true" /> Back to sign in</button>}
                    </p>
                </div>
            </main>
        </div>
    );
}
