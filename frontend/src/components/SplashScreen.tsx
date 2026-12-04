import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Music2 } from 'lucide-react';

export function SplashScreen({ onFinish }: { onFinish?: () => void }) {
  const navigate = useNavigate();

  useEffect(() => {
    const timer = setTimeout(() => {
      if (onFinish) {
        onFinish();
      } else {
        navigate('/home', { replace: true });
      }
    }, 1500);
    return () => clearTimeout(timer);
  }, [navigate, onFinish]);

  return (
    <div className="min-h-dvh w-full bg-bg-main flex flex-col items-center justify-center px-6 text-center select-none">
      <div className="relative mb-6">
        <div className="w-24 h-24 rounded-3xl bg-brand-purple flex items-center justify-center shadow-2xl shadow-brand-purple/30 animate-pulse">
          <Music2 className="w-12 h-12 text-white" />
        </div>
        <span className="absolute -bottom-1 -right-1 flex h-5 w-5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-light opacity-75" />
          <span className="relative inline-flex rounded-full h-5 w-5 bg-brand-light border-2 border-bg-main" />
        </span>
      </div>

      <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text-primary">
        TuneTogether
      </h1>
      <p className="mt-2 text-sm sm:text-base text-text-secondary">
        Music sounds better together.
      </p>

      {/* Smooth loading bar */}
      <div className="mt-8 w-44 h-1.5 rounded-full bg-bg-card overflow-hidden">
        <div className="h-full bg-brand-purple rounded-full animate-[pulse_1.2s_ease-in-out_infinite] w-2/3" />
      </div>
    </div>
  );
}
