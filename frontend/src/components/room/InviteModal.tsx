import { Copy, Share2, X, Check } from 'lucide-react';
import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';

interface InviteModalProps {
  open: boolean;
  roomId: string;
  roomName: string;
  onClose: () => void;
  onShared?: (method: string) => void;
}

export function InviteModal({ open, roomId, roomName, onClose, onShared }: InviteModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const inviteUrl = `${window.location.origin}/join/${roomId}`;
  const shareText = `Join my TuneTogether Jam "${roomName}"! Listen live with me: ${inviteUrl}`;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    onShared?.('copy');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Join ${roomName} on TuneTogether`,
          text: `Listen to music synchronously with me in ${roomName}!`,
          url: inviteUrl,
        });
        onShared?.('native');
      } catch {
        // cancelled
      }
    } else {
      handleCopy();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-3xl bg-bg-secondary p-6 border border-white/10 shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-text-primary">Invite Friends</h3>
            <p className="text-xs text-text-secondary">Room Code: {roomId}</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-bg-card text-text-muted hover:text-text-primary"
            aria-label="Close invite"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex justify-center py-2">
          <div className="p-3 rounded-2xl bg-white">
            <QRCodeSVG value={inviteUrl} size={148} />
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-xl bg-bg-input p-2.5">
          <input
            type="text"
            readOnly
            value={inviteUrl}
            className="flex-1 bg-transparent text-xs text-text-secondary focus:outline-none truncate"
          />
          <button
            onClick={handleCopy}
            className="px-3 py-1.5 rounded-lg bg-brand-purple hover:bg-brand-hover text-xs font-semibold text-white flex items-center gap-1.5 shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs font-semibold">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
            target="_blank"
            rel="noreferrer"
            onClick={() => onShared?.('whatsapp')}
            className="py-2.5 rounded-xl bg-bg-card hover:bg-[#2f2f2f] text-center text-status-online transition"
          >
            WhatsApp
          </a>
          <a
            href={`https://t.me/share/url?url=${encodeURIComponent(inviteUrl)}&text=${encodeURIComponent(
              `Join my TuneTogether Jam: ${roomName}`
            )}`}
            target="_blank"
            rel="noreferrer"
            onClick={() => onShared?.('telegram')}
            className="py-2.5 rounded-xl bg-bg-card hover:bg-[#2f2f2f] text-center text-sky-400 transition"
          >
            Telegram
          </a>
          <button
            onClick={handleNativeShare}
            className="py-2.5 rounded-xl bg-bg-card hover:bg-[#2f2f2f] text-center text-brand-light flex items-center justify-center gap-1 transition"
          >
            <Share2 className="w-3.5 h-3.5" /> Share
          </button>
        </div>
      </div>
    </div>
  );
}
