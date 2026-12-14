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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
    >
      <div className="relative w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-6 sm:p-8 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar janela de QR Code"
          className="absolute right-4 top-4 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-slate-100 transition-colors"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-amber-400/10 text-amber-400">
            <QrCode className="h-5 w-5" />
          </div>
          <h2 id="qr-modal-title" className="font-display text-2xl font-bold text-slate-100">
            Acesso pelo Celular
          </h2>
          <p className="mt-1.5 text-sm text-slate-400 max-w-xs">
            Peça para a família apontar a câmera do celular para o QR Code abaixo para se cadastrar e votar.
          </p>

          <div className="mt-6 rounded-2xl bg-white p-5 shadow-lg">
            <QRCodeSVG
              value={voteUrl}
              size={220}
              level="M"
              bgColor="#ffffff"
              fgColor="#020617"
            />
          </div>

          <div className="mt-5 w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="truncate text-xs font-mono-tabular text-slate-300">{voteUrl}</span>
            <button
              type="button"
              onClick={handleCopy}
              className="shrink-0 min-h-[36px] px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-xs font-semibold hover:bg-amber-300 transition-colors flex items-center gap-1.5 whitespace-nowrap"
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
