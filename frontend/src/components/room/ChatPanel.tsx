import React, { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { ChatMessage } from '../../types';
import { Avatar } from '../Avatar';

interface ChatPanelProps {
  messages: ChatMessage[];
  currentUserId?: string;
  typingUsers: string[];
  onSendMessage: (text: string) => void;
  onTyping: (isTyping: boolean) => void;
}

export function ChatPanel({
  messages,
  currentUserId,
  typingUsers,
  onSendMessage,
  onTyping,
}: ChatPanelProps) {
  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, typingUsers.length]);

  const handleChange = (val: string) => {
    setText(val);
    onTyping(val.trim().length > 0);
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = window.setTimeout(() => {
      onTyping(false);
    }, 1500);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean) return;
    onSendMessage(clean);
    setText('');
    onTyping(false);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex-1 overflow-y-auto space-y-3 pr-1 pb-2">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-8">
            <p className="text-sm font-medium text-text-secondary">No messages yet</p>
            <p className="text-xs text-text-muted mt-1">
              Say hello to everyone listening in this Jam!
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isOwn = msg.senderId && msg.senderId === currentUserId;
            return (
              <div
                key={msg._id}
                className={`flex items-end gap-2 ${isOwn ? 'flex-row-reverse' : 'flex-row'}`}
              >
                {!isOwn && (
                  <Avatar src={msg.senderAvatar} name={msg.senderName} size="xs" />
                )}
                <div
                  className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-sm ${
                    isOwn
                      ? 'bg-brand-purple text-white rounded-br-sm'
                      : 'bg-bg-card text-text-primary rounded-bl-sm'
                  }`}
                >
                  {!isOwn && (
                    <p className="text-[11px] font-semibold text-brand-light mb-0.5">
                      {msg.senderName}
                    </p>
                  )}
                  <p className="leading-snug break-words">{msg.message}</p>
                  <p
                    className={`text-[10px] mt-1 ${
                      isOwn ? 'text-white/70 text-right' : 'text-text-muted'
                    }`}
                  >
                    {new Date(msg.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {typingUsers.length > 0 && (
        <p className="text-[11px] text-brand-light italic px-1 py-1">
          {typingUsers.join(', ')} {typingUsers.length === 1 ? 'is' : 'are'} typing...
        </p>
      )}

      <form onSubmit={handleSubmit} className="flex items-center gap-2 pt-2 border-t border-white/5">
        <input
          type="text"
          value={text}
          onChange={(e) => handleChange(e.target.value)}
          maxLength={1000}
          placeholder="Message the Jam room..."
          className="flex-1 rounded-xl bg-bg-input px-4 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-brand-purple"
        />
        <button
          type="submit"
          disabled={!text.trim()}
          className="p-2.5 rounded-xl bg-brand-purple hover:bg-brand-hover disabled:opacity-40 text-white transition"
          aria-label="Send message"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
