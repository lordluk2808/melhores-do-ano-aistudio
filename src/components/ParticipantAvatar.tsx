import { useEffect, useState } from 'react';
import { User } from 'lucide-react';

interface ParticipantAvatarProps {
  name: string;
  avatarUrl: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'hero';
  shape?: 'circle' | 'portrait';
  goldFrame?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<ParticipantAvatarProps['size']>, string> = {
  sm: 'w-10 h-10 text-sm',
  md: 'w-14 h-14 text-base',
  lg: 'w-20 h-20 text-xl',
  xl: 'w-28 h-28 text-2xl',
  hero: 'w-44 h-44 sm:w-52 sm:h-52 text-5xl',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function ParticipantAvatar({
  name,
  avatarUrl,
  size = 'md',
  shape = 'circle',
  goldFrame = false,
  className = '',
}: ParticipantAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const showImage = Boolean(avatarUrl) && !imgFailed;

  if (shape === 'portrait') {
    return (
      <div
        className={`relative aspect-[4/3] w-full overflow-hidden bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 flex items-center justify-center select-none ${className}`}
      >
        {showImage ? (
          <img
            src={avatarUrl!}
            alt={`Foto de ${name}`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-28 w-28 items-center justify-center rounded-full bg-slate-900/90 ring-2 ring-amber-400/70 text-amber-300 font-display text-3xl font-semibold tracking-tight">
            {name.trim() ? (
              <span>{getInitials(name)}</span>
            ) : (
              <User className="h-12 w-12 text-slate-400" />
            )}
          </div>
        )}
      </div>
    );
  }

  const frameClass = goldFrame
    ? 'ring-2 ring-amber-400 shadow-[0_0_32px_rgba(251,191,36,0.28)]'
    : 'ring-1 ring-slate-700/80';

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 flex items-center justify-center select-none ${SIZE_CLASSES[size]} ${frameClass} ${className}`}
    >
      {showImage ? (
        <img
          src={avatarUrl!}
          alt={`Foto de ${name}`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex flex-col items-center justify-center text-amber-300/90 font-display font-semibold tracking-tight">
          {name.trim() ? (
            <span>{getInitials(name)}</span>
          ) : (
            <User className="w-1/2 h-1/2 text-slate-400" />
          )}
        </div>
      )}
    </div>
  );
}
