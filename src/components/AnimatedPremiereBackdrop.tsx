import { BokehParticles } from './BokehParticles';

export type PremiereBackdropVariant = 'default' | 'tie' | 'spotlight';

interface AnimatedPremiereBackdropProps {
  variant?: PremiereBackdropVariant;
  highDust?: boolean;
}

export function AnimatedPremiereBackdrop({
  variant = 'default',
  highDust = false,
}: AnimatedPremiereBackdropProps) {
  const isTie = variant === 'tie';
  const showCenterBeam = variant === 'spotlight';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Holofotes de estreia balançando suavemente */}
      <div
        className={`absolute -inset-x-[12%] -top-10 bottom-0 ${
          isTie ? 'spotlight-beam-tie-left' : 'spotlight-beam-left'
        }`}
      />
      <div
        className={`absolute -inset-x-[12%] -top-10 bottom-0 ${
          isTie ? 'spotlight-beam-tie-right' : 'spotlight-beam-right'
        }`}
      />
      {showCenterBeam && (
        <div className="spotlight-beam-center absolute -inset-x-[8%] -top-10 bottom-0" />
      )}

      {/* Poeira dourada / partículas bokeh flutuando */}
      <BokehParticles intensity={highDust ? 'high' : 'normal'} />
    </div>
  );
}
