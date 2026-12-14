import { Check, Copy, QrCode, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';

interface QrCodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  voteUrl: string;
}

export function QrCodeModal({ isOpen, onClose, voteUrl }: QrCodeModalProps) {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(voteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore clipboard permissions
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#070709]/85 backdrop-blur-xl p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
    >
      <div className="gala-card-gold relative w-full max-w-md rounded-3xl p-6 sm:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar janela de QR Code"
          className="absolute right-4 top-4 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-white/5 hover:text-[#F3E5AB] transition-colors"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#D4AF37]/15 text-[#F3E5AB] ring-1 ring-[#D4AF37]/40">
            <QrCode className="h-5 w-5" />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
            Convite VIP
          </p>
          <h2 id="qr-modal-title" className="mt-1 font-display text-2xl font-bold text-liquid-gold">
            Credencial da Plateia
          </h2>
          <p className="mt-1.5 text-sm text-slate-300 max-w-xs">
            Aponte a câmera do celular para acessar sua credencial VIP, colocar uma foto engraçada ou divertida e votar ao vivo.
          </p>

          <div className="mt-6 rounded-2xl bg-[#F3E5AB] p-4 shadow-[0_0_36px_rgba(212,175,55,0.28)] ring-2 ring-[#D4AF37]">
            <QRCodeSVG
              value={voteUrl}
              size={212}
              level="M"
              bgColor="#F3E5AB"
              fgColor="#070709"
            />
          </div>

          <div className="mt-5 w-full rounded-xl bg-[#070709]/90 border border-[#D4AF37]/30 px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="truncate text-xs font-mono-tabular text-[#F3E5AB]/85">{voteUrl}</span>
            <button
              type="button"
              onClick={handleCopy}
              className="btn-liquid-gold shimmer-gold shrink-0 min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copiar Link</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
