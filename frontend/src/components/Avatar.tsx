import { resolveMediaUrl } from '../services/api';
import { getInitials } from '../utils/format';

interface AvatarProps {
  src?: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  online?: boolean;
  speaking?: boolean;
  className?: string;
}

const SIZE_CLASSES = {
  xs: 'w-7 h-7 text-xs',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

export function Avatar({
  src,
  name,
  size = 'md',
  online,
  speaking,
  className = '',
}: AvatarProps) {
  const resolved = resolveMediaUrl(src);

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full bg-bg-input font-semibold text-white select-none ${
        SIZE_CLASSES[size]
      } ${speaking ? 'ring-2 ring-status-online ring-offset-2 ring-offset-bg-main' : ''} ${className}`}
    >
      {resolved ? (
        <img
          src={resolved}
          alt={name || 'Avatar'}
          className="w-full h-full rounded-full object-cover"
        />
      ) : (
        <span>{getInitials(name)}</span>
      )}
      {typeof online === 'boolean' && (
        <span
          className={`absolute bottom-0 right-0 block w-2.5 h-2.5 rounded-full border-2 border-bg-secondary ${
            online ? 'bg-status-online' : 'bg-text-muted'
          }`}
        />
      )}
    </div>
  );
}
