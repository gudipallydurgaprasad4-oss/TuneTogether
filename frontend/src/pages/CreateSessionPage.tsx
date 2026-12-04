import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Radio, Lock, Globe, Users, Loader2 } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useToast } from '../context/ToastContext';

export function CreateSessionPage() {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [maxParticipants, setMaxParticipants] = useState(20);
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const navigate = useNavigate();
  const { showToast } = useToast();

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (name.trim().length < 2) {
      setError('Room name must be at least 2 characters');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ room: { roomId: string; name: string } }>('/rooms', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          visibility,
          maxParticipants,
          password: password.trim() || undefined,
        }),
      });
      showToast(`Jam "${res.room.name}" created! Room ID: ${res.room.roomId}`, 'success');
      navigate(`/room/${res.room.roomId}`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create session');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh bg-bg-main px-4 py-6 pb-24">
      <div className="max-w-lg mx-auto">
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 text-sm text-text-secondary hover:text-text-primary mb-5"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>

        <div className="rounded-3xl bg-bg-secondary p-6 shadow-xl border border-white/5">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-11 h-11 rounded-2xl bg-brand-purple/20 text-brand-light flex items-center justify-center">
              <Radio className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-text-primary">Create a Jam Session</h1>
              <p className="text-xs text-text-secondary">
                Host synchronized music with chat, reactions, and voice.
              </p>
            </div>
          </div>

          {error && (
            <div className="mb-4 rounded-2xl bg-status-error/15 border border-status-error/30 px-4 py-3 text-xs text-red-300">
              {error}
            </div>
          )}

          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1.5">
                Room Name *
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Late Night Telugu Vibes"
                className="w-full rounded-xl bg-bg-input px-4 py-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-brand-purple"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1.5">
                Room Description (Optional)
              </label>
              <textarea
                rows={2}
                maxLength={240}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Tell friends what vibe we are playing..."
                className="w-full rounded-xl bg-bg-input px-4 py-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-brand-purple resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-text-secondary mb-2">
                Room Visibility
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setVisibility('public')}
                  className={`flex items-center gap-2.5 p-3.5 rounded-2xl border text-left transition ${
                    visibility === 'public'
                      ? 'bg-brand-purple/20 border-brand-purple text-text-primary'
                      : 'bg-bg-card border-white/5 text-text-secondary'
                  }`}
                >
                  <Globe className="w-5 h-5 text-brand-light shrink-0" />
                  <div>
                    <p className="text-sm font-semibold">Public</p>
                    <p className="text-[11px] text-text-muted">Discoverable</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setVisibility('private')}
                  className={`flex items-center gap-2.5 p-3.5 rounded-2xl border text-left transition ${
                    visibility === 'private'
                      ? 'bg-brand-purple/20 border-brand-purple text-text-primary'
                      : 'bg-bg-card border-white/5 text-text-secondary'
                  }`}
                >
                  <Lock className="w-5 h-5 text-brand-light shrink-0" />
                  <div>
                    <p className="text-sm font-semibold">Private</p>
                    <p className="text-[11px] text-text-muted">Invite link only</p>
                  </div>
                </button>
              </div>
            </div>

            <div>
              <label className="flex items-center justify-between text-xs font-medium text-text-secondary mb-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" /> Maximum Participants
                </span>
                <span className="text-brand-light font-semibold">{maxParticipants} listeners</span>
              </label>
              <input
                type="range"
                min={2}
                max={100}
                value={maxParticipants}
                onChange={(e) => setMaxParticipants(Number(e.target.value))}
                className="w-full tt-slider bg-bg-input rounded-full"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-text-secondary mb-1.5">
                Optional Room Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Leave blank for no password"
                className="w-full rounded-xl bg-bg-input px-4 py-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-brand-purple"
              />
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate('/home')}
                className="flex-1 rounded-xl bg-bg-card hover:bg-[#2f2f2f] py-3.5 text-sm font-semibold text-text-secondary transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-[2] rounded-xl bg-brand-purple hover:bg-brand-hover disabled:opacity-60 py-3.5 text-sm font-semibold text-white transition flex items-center justify-center gap-2"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Create Jam
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
