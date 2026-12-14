import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  alpha: number;
  phase: number;
  tint: string;
}

const GOLD_TINTS = [
  '243, 229, 171', // Champagne Gold
  '212, 175, 55',  // Metallic Gold
  '251, 191, 36',  // Amber Gold
];

export function BokehParticles({ intensity = 'normal' }: { intensity?: 'normal' | 'high' }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let animationId = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const count = intensity === 'high' ? 56 : 34;
    const particles: Particle[] = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1.5 + Math.random() * 4.5,
      vy: -(0.12 + Math.random() * 0.34),
      vx: (Math.random() - 0.5) * 0.16,
      alpha: 0.12 + Math.random() * 0.42,
      phase: Math.random() * Math.PI * 2,
      tint: GOLD_TINTS[Math.floor(Math.random() * GOLD_TINTS.length)],
    }));

    const renderFrame = (time: number) => {
      ctx.clearRect(0, 0, width, height);

      for (const p of particles) {
        if (!prefersReduced) {
          p.y += p.vy;
          p.x += p.vx + Math.sin(time * 0.0007 + p.phase) * 0.08;

          if (p.y < -16) {
            p.y = height + 16;
            p.x = Math.random() * width;
          }
          if (p.x < -16) p.x = width + 16;
          if (p.x > width + 16) p.x = -16;
        }

        const pulse = prefersReduced
          ? p.alpha
          : p.alpha * (0.65 + 0.35 * Math.sin(time * 0.0014 + p.phase));

        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 2.4);
        grad.addColorStop(0, `rgba(${p.tint}, ${pulse})`);
        grad.addColorStop(0.45, `rgba(${p.tint}, ${pulse * 0.45})`);
        grad.addColorStop(1, `rgba(${p.tint}, 0)`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 2.4, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!prefersReduced) {
        animationId = requestAnimationFrame(renderFrame);
      }
    };

    animationId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener('resize', resize);
    };
  }, [intensity]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}
