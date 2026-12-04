import React, { useState } from 'react';
import { X, UploadCloud, Music, Image as ImageIcon, Loader2 } from 'lucide-react';
import { SongGenre, SongLanguage } from '../types';
import { uploadWithProgress } from '../services/api';
import { useToast } from '../context/ToastContext';

interface UploadModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const LANGUAGES: SongLanguage[] = ['Telugu', 'Hindi', 'English'];
const GENRES: SongGenre[] = ['Romantic', 'Item / Party', 'Action', 'Drama', 'Other'];

export function UploadModal({ open, onClose, onSuccess }: UploadModalProps) {
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [album, setAlbum] = useState('');
  const [language, setLanguage] = useState<SongLanguage>('Telugu');
  const [genre, setGenre] = useState<SongGenre>('Romantic');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [artworkFile, setArtworkFile] = useState<File | null>(null);
  const [detectedDuration, setDetectedDuration] = useState<number>(180);
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const { showToast } = useToast();

  if (!open) return null;

  const handleAudioSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setError('');
    if (!file) return;

    const maxBytes = 25 * 1024 * 1024;
    if (file.size > maxBytes) {
      setError('Audio file exceeds the 25MB limit.');
      return;
    }

    setAudioFile(file);
    if (!title) {
      setTitle(file.name.replace(/\.[^.]+$/, ''));
    }

    // Detect real duration using HTML5 Audio metadata
    const tempAudio = new Audio();
    const objUrl = URL.createObjectURL(file);
    tempAudio.src = objUrl;
    tempAudio.onloadedmetadata = () => {
      if (Number.isFinite(tempAudio.duration) && tempAudio.duration > 0) {
        setDetectedDuration(Math.round(tempAudio.duration));
      }
      URL.revokeObjectURL(objUrl);
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!audioFile) {
      setError('Please select an audio file (MP3, WAV, OGG, M4A, FLAC, WebM).');
      return;
    }
    if (!title.trim() || !artist.trim()) {
      setError('Song title and artist name are required.');
      return;
    }
    if (!rightsConfirmed) {
      setError('You must confirm you own or have permission to share this audio.');
      return;
    }

    const fd = new FormData();
    fd.append('audio', audioFile);
    if (artworkFile) fd.append('artwork', artworkFile);
    fd.append('title', title.trim());
    fd.append('artist', artist.trim());
    if (album.trim()) fd.append('album', album.trim());
    fd.append('language', language);
    fd.append('genre', genre);
    fd.append('duration', String(detectedDuration));
    fd.append('rightsConfirmed', 'true');

    setUploading(true);
    setProgress(0);
    try {
      await uploadWithProgress('/uploads', fd, setProgress);
      showToast(`"${title.trim()}" uploaded to My Uploads!`, 'success');
      setTitle('');
      setArtist('');
      setAlbum('');
      setAudioFile(null);
      setArtworkFile(null);
      setRightsConfirmed(false);
      onSuccess();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 sm:p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-bg-secondary p-6 shadow-2xl border border-white/10 max-h-[92dvh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-text-primary">Upload Your Song</h2>
            <p className="text-xs text-text-secondary">
              MP3, WAV, OGG, M4A, AAC, FLAC · Max 25MB
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-bg-card text-text-muted hover:text-text-primary"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-2xl bg-status-error/15 border border-status-error/30 px-4 py-3 text-xs text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/15 bg-bg-card p-5 cursor-pointer hover:border-brand-purple transition text-center">
            <UploadCloud className="w-8 h-8 text-brand-light" />
            <span className="text-sm font-medium text-text-primary">
              {audioFile ? audioFile.name : 'Tap to choose audio file'}
            </span>
            <span className="text-xs text-text-muted">
              {audioFile
                ? `${(audioFile.size / (1024 * 1024)).toFixed(2)} MB · ${detectedDuration}s`
                : 'Audio is stored in object storage, never inside MongoDB'}
            </span>
            <input
              type="file"
              accept=".mp3,.wav,.ogg,.m4a,.aac,.flac,.webm,audio/*"
              onChange={handleAudioSelect}
              className="hidden"
            />
          </label>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-text-secondary mb-1">Song Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Track title"
                className="w-full rounded-xl bg-bg-input px-3.5 py-2.5 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-brand-purple"
              />
            </div>
            <div>
              <label className="block text-xs text-text-secondary mb-1">Artist Name *</label>
              <input
                type="text"
                required
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                placeholder="Artist or creator"
                className="w-full rounded-xl bg-bg-input px-3.5 py-2.5 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-brand-purple"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-text-secondary mb-1">Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as SongLanguage)}
                className="w-full rounded-xl bg-bg-input px-3.5 py-2.5 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-brand-purple"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-text-secondary mb-1">Genre</label>
              <select
                value={genre}
                onChange={(e) => setGenre(e.target.value as SongGenre)}
                className="w-full rounded-xl bg-bg-input px-3.5 py-2.5 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-brand-purple"
              >
                {GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-text-secondary mb-1">Album (Optional)</label>
              <input
                type="text"
                value={album}
                onChange={(e) => setAlbum(e.target.value)}
                placeholder="Single / EP"
                className="w-full rounded-xl bg-bg-input px-3.5 py-2.5 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-brand-purple"
              />
            </div>
            <div>
              <label className="block text-xs text-text-secondary mb-1">Artwork (Optional)</label>
              <label className="flex items-center gap-2 rounded-xl bg-bg-input px-3.5 py-2.5 text-sm text-text-secondary cursor-pointer hover:text-text-primary">
                <ImageIcon className="w-4 h-4 text-brand-light shrink-0" />
                <span className="truncate">{artworkFile ? artworkFile.name : 'Cover image'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setArtworkFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <label className="flex items-start gap-3 rounded-2xl bg-bg-card p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={rightsConfirmed}
              onChange={(e) => setRightsConfirmed(e.target.checked)}
              className="mt-0.5 accent-brand-purple w-4 h-4"
            />
            <span className="text-xs text-text-secondary leading-relaxed">
              I confirm that I own the copyright or hold explicit permission to upload and stream this audio to other TuneTogether listeners.
            </span>
          </label>

          {uploading && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-text-secondary">
                <span>Uploading audio...</span>
                <span>{progress}%</span>
              </div>
              <div className="h-2 rounded-full bg-bg-input overflow-hidden">
                <div
                  className="h-full bg-brand-purple transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={uploading}
            className="w-full rounded-xl bg-brand-purple hover:bg-brand-hover disabled:opacity-60 py-3.5 text-sm font-semibold text-white transition flex items-center justify-center gap-2"
          >
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Music className="w-4 h-4" />}
            {uploading ? `Uploading (${progress}%)` : 'Upload Song'}
          </button>
        </form>
      </div>
    </div>
  );
}
