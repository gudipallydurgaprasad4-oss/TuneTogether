import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Music2, Camera, ArrowLeft, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../services/api';

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

export function AuthPage() {
  const [mode, setMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string>('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const { login, register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo = (location.state as { from?: string } | null)?.from || '/home';

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setSubmitting(true);

    try {
      if (mode === 'login') {
        if (!identifier.trim() || !password) {
          throw new Error('Please enter your email/username and password');
        }
        await login(identifier.trim(), password);
        showToast('Welcome back to TuneTogether!', 'success');
        navigate(returnTo, { replace: true });
      } else if (mode === 'register') {
        if (username.trim().length < 2) {
          throw new Error('Username must be at least 2 characters');
        }
        if (!email.includes('@')) {
          throw new Error('Please enter a valid email address');
        }
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters');
        }
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match');
        }

        const fd = new FormData();
        fd.append('username', username.trim());
        fd.append('email', email.trim());
        fd.append('password', password);
        fd.append('confirmPassword', confirmPassword);
        if (avatarFile) {
          fd.append('avatar', avatarFile);
        }
        await register(fd);
        showToast('Account created! Let the Jam begin.', 'success');
        navigate(returnTo, { replace: true });
      } else if (mode === 'forgot') {
        const res = await apiRequest<{ message: string; devResetToken?: string }>(
          '/auth/forgot-password',
          {
            method: 'POST',
            body: JSON.stringify({ email: email.trim() }),
          }
        );
        setInfoMsg(
          res.devResetToken
            ? `${res.message} Dev reset token: ${res.devResetToken}`
            : res.message
        );
        if (res.devResetToken) {
          setResetToken(res.devResetToken);
          setMode('reset');
        }
      } else if (mode === 'reset') {
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match');
        }
        const res = await apiRequest<{ message: string }>('/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ token: resetToken.trim(), password, confirmPassword }),
        });
        showToast(res.message, 'success');
        setMode('login');
        setPassword('');
        setConfirmPassword('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemoUser = async () => {
    setError('');
    setSubmitting(true);
    try {
      await login('demo@tunetogether.app', 'Demo@1234');
      showToast('Signed in as Aarav (Demo Account)', 'success');
      navigate(returnTo, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh bg-bg-main flex flex-col justify-center px-4 py-8">
      <div className="w-full max-w-md mx-auto">
        <button
          onClick={() => navigate('/home')}
          className="inline-flex items-center gap-2 text-sm text-text-secondary hover:text-text-primary mb-6 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Discover
        </button>

        <div className="rounded-3xl bg-bg-secondary p-6 sm:p-8 shadow-2xl border border-white/5">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-11 h-11 rounded-2xl bg-brand-purple flex items-center justify-center">
              <Music2 className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-text-primary">TuneTogether</h1>
              <p className="text-xs text-text-secondary">Music sounds better together.</p>
            </div>
          </div>

          {(mode === 'login' || mode === 'register') && (
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-bg-main mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`py-2.5 rounded-xl text-sm font-semibold transition ${
                  mode === 'login'
                    ? 'bg-brand-purple text-white'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Log In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`py-2.5 rounded-xl text-sm font-semibold transition ${
                  mode === 'register'
                    ? 'bg-brand-purple text-white'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                Sign Up
              </button>
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-2xl bg-status-error/15 border border-status-error/30 px-4 py-3 text-xs sm:text-sm text-red-300">
              {error}
            </div>
          )}

          {infoMsg && (
            <div className="mb-4 rounded-2xl bg-brand-purple/20 border border-brand-light/30 px-4 py-3 text-xs text-brand-light break-all">
              {infoMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div className="flex items-center gap-4">
                  <label className="relative cursor-pointer group">
                    <div className="w-16 h-16 rounded-full bg-bg-input flex items-center justify-center overflow-hidden border border-white/10 group-hover:border-brand-light transition">
                      {avatarPreview ? (
                        <img src={avatarPreview} alt="Avatar preview" className="w-full h-full object-cover" />
                      ) : (
                        <Camera className="w-6 h-6 text-text-muted group-hover:text-brand-light" />
                      )}
                    </div>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleAvatarChange}
                      className="hidden"
                    />
                  </label>
                  <div className="text-xs text-text-secondary">
                    <p className="font-medium text-text-primary">Profile Picture</p>
                    <p>Optional · JPG, PNG, or WebP</p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-text-secondary mb-1.5">
                    Username
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. rahul_beats"
                    className="w-full rounded-xl bg-bg-input px-4 py-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-brand-purple"
                  />
                </div>
              </>
            )}

            {(mode === 'register' || mode === 'forgot') && (
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl bg-bg-input px-4 py-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-brand-purple"
                />
              </div>
            )}

            {mode === 'login' && (
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5">
                  Email or Username
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="you@example.com or username"
                  className="w-full rounded-xl bg-bg-input px-4 py-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-brand-purple"
                />
              </div>
            )}

            {mode === 'reset' && (
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5">
                  Reset Token
                </label>
                <input
                  type="text"
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="Paste your reset token"
                  className="w-full rounded-xl bg-bg-input px-4 py-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-brand-purple"
                />
              </div>
            )}

            {(mode === 'login' || mode === 'register' || mode === 'reset') && (
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full rounded-xl bg-bg-input px-4 py-3 pr-11 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-brand-purple"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {(mode === 'register' || mode === 'reset') && (
              <div>
                <label className="block text-xs font-medium text-text-secondary mb-1.5">
                  Confirm Password
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat your password"
                  className="w-full rounded-xl bg-bg-input px-4 py-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-brand-purple"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-brand-purple hover:bg-brand-hover disabled:opacity-60 py-3.5 text-sm font-semibold text-white transition flex items-center justify-center gap-2"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'login' && 'Log In'}
              {mode === 'register' && 'Create Account'}
              {mode === 'forgot' && 'Generate Reset Token'}
              {mode === 'reset' && 'Reset Password'}
            </button>
          </form>

          {mode === 'login' && (
            <div className="mt-4 flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => {
                  setMode('forgot');
                  setError('');
                }}
                className="text-brand-light hover:underline"
              >
                Forgot password?
              </button>
              <button
                type="button"
                onClick={fillDemoUser}
                disabled={submitting}
                className="text-text-secondary hover:text-text-primary underline"
              >
                Quick Demo Login
              </button>
            </div>
          )}

          {(mode === 'forgot' || mode === 'reset') && (
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
                setInfoMsg('');
              }}
              className="mt-4 w-full text-center text-xs text-brand-light hover:underline"
            >
              Return to Log In
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
