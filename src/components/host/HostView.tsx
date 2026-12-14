import { Database, QrCode, Volume2, VolumeX, X } from 'lucide-react';
import { useState } from 'react';
import schemaSql from '../../../supabase/schema.sql?raw';
import { useCeremonyData } from '../../hooks/useCeremonyData';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { AnimatedPremiereBackdrop } from '../AnimatedPremiereBackdrop';
import { QrCodeModal } from '../QrCodeModal';
import { SupabaseSetupNotice } from '../SupabaseSetupNotice';
import { CategoriesManager } from './CategoriesManager';
import { CeremonyStage } from './CeremonyStage';
import { ParticipantsManager } from './ParticipantsManager';

type HostTab = 'stage' | 'participants' | 'categories';

export function HostView() {
  const [activeTab, setActiveTab] = useState<HostTab>('stage');
  const [qrOpen, setQrOpen] = useState(false);
  const [sqlOpen, setSqlOpen] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [muted, setMuted] = useState(false);

  const {
    participants,
    categories,
    eventState,
    votes,
    loading,
    schemaMissing,
    error,
    refreshAll,
  } = useCeremonyData({ seedDefaultsIfEmpty: true });

  const voteUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/votar` : '/votar';

  if (!isSupabaseConfigured || schemaMissing) {
    return (
      <SupabaseSetupNotice
        schemaMissing={schemaMissing}
        errorMessage={error}
        onRetry={refreshAll}
      />
    );
  }

  const handleStartCategory = async (categoryId: string) => {
    if (!supabase) return;
    const existingVotesForCat = votes.filter((v) => v.category_id === categoryId);
    const maxRound = existingVotesForCat.reduce((max, v) => Math.max(max, v.round || 1), 0);
    const nextRound = maxRound + 1;

    await supabase
      .from('event_state')
      .update({
        status: 'voting',
        active_category_id: categoryId,
        tied_candidates: [],
        round: nextRound,
        updated_at: new Date().toISOString(),
      })
      .eq('id', 1);

    setActiveTab('stage');
    await refreshAll();
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(schemaSql);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2000);
    } catch {
      // ignore
    }
  };

  const allCompleted = categories.length > 0 && categories.every((c) => Boolean(c.winner_id));
  const isPodiumStage =
    activeTab === 'stage' &&
    eventState?.status === 'lobby' &&
    allCompleted &&
    participants.length > 0;
  const isTieBackdrop = activeTab === 'stage' && eventState?.status === 'tie_breaker';
  const isCenterSpotlight =
    isPodiumStage ||
    (activeTab === 'stage' &&
      (eventState?.status === 'revealing' || eventState?.status === 'winner'));

  return (
    <div
      className={`relative min-h-screen text-slate-100 flex flex-col ${
        isTieBackdrop ? 'gala-backdrop-tie' : 'gala-backdrop'
      }`}
    >
      {/* Background padrão animado: Holofotes de Estreia + Poeira Dourada */}
      <AnimatedPremiereBackdrop
        variant={isTieBackdrop ? 'tie' : isCenterSpotlight ? 'spotlight' : 'default'}
        highDust={
          isPodiumStage || (activeTab === 'stage' && eventState?.status === 'winner')
        }
      />

      {/* Top Bar Contract: Zone 1 (Wordmark) — Zone 2 (3 nav tabs) — Zone 3 (1 Primary CTA) */}
      <header className="sticky top-0 z-30 border-b border-[#D4AF37]/20 bg-[#070709]/85 backdrop-blur-xl">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-[72px] flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('stage')}
            className="font-display text-lg sm:text-xl font-bold tracking-wider text-liquid-gold whitespace-nowrap shrink-0 text-left"
          >
            Melhores do Ano
          </button>

          <nav className="flex items-center gap-4 sm:gap-7 text-sm font-medium overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('stage')}
              className={`py-2 whitespace-nowrap shrink-0 transition-colors border-b-2 tracking-wide ${
                activeTab === 'stage'
                  ? 'border-[#D4AF37] text-[#F3E5AB]'
                  : 'border-transparent text-slate-400 hover:text-[#F3E5AB]'
              }`}
            >
              Palco
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('participants')}
              className={`py-2 whitespace-nowrap shrink-0 transition-colors border-b-2 tracking-wide ${
                activeTab === 'participants'
                  ? 'border-[#D4AF37] text-[#F3E5AB]'
                  : 'border-transparent text-slate-400 hover:text-[#F3E5AB]'
              }`}
            >
              Participantes
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('categories')}
              className={`py-2 whitespace-nowrap shrink-0 transition-colors border-b-2 tracking-wide ${
                activeTab === 'categories'
                  ? 'border-[#D4AF37] text-[#F3E5AB]'
                  : 'border-transparent text-slate-400 hover:text-[#F3E5AB]'
              }`}
            >
              Categorias
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Ativar áudio da cerimônia' : 'Silenciar áudio da cerimônia'}
              title={muted ? 'Som desligado' : 'Áudio da Cerimônia'}
              className="gala-card min-h-[42px] px-3 py-2 rounded-xl text-xs font-medium text-[#F3E5AB] hover:border-[#D4AF37]/60 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              {muted ? (
                <VolumeX className="h-4 w-4 text-slate-400" />
              ) : (
                <Volume2 className="h-4 w-4 text-[#D4AF37]" />
              )}
              <span className="hidden md:inline">
                {muted ? 'Som desligado' : 'Áudio da Cerimônia'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="btn-liquid-gold shimmer-gold min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <QrCode className="h-4 w-4" />
              <span>Convite QR</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1">
        {loading || !eventState ? (
          <div className="flex min-h-[60vh] items-center justify-center text-sm tracking-widest text-[#F3E5AB]/70">
            Preparando o tapete vermelho...
          </div>
        ) : activeTab === 'stage' ? (
          <CeremonyStage
            participants={participants}
            categories={categories}
            eventState={eventState}
            votes={votes}
            muted={muted}
            onStartCategory={handleStartCategory}
            onOpenParticipants={() => setActiveTab('participants')}
            onRefresh={refreshAll}
          />
        ) : activeTab === 'participants' ? (
          <ParticipantsManager participants={participants} onRefresh={refreshAll} />
        ) : (
          <CategoriesManager
            categories={categories}
            participants={participants}
            votes={votes}
            onRefresh={refreshAll}
            onStartCategory={handleStartCategory}
          />
        )}
      </main>

      <footer className="relative z-10 border-t border-[#D4AF37]/15 py-4 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
          <span className="tracking-wider">Melhores do Ano da Família</span>
          <button
            type="button"
            onClick={() => setSqlOpen(true)}
            className="inline-flex items-center gap-1.5 text-slate-400 hover:text-[#F3E5AB] transition-colors py-1"
          >
            <Database className="h-3.5 w-3.5 text-[#D4AF37]" />
            <span>Ver Script SQL do Supabase</span>
          </button>
        </div>
      </footer>

      <QrCodeModal isOpen={qrOpen} onClose={() => setQrOpen(false)} voteUrl={voteUrl} />

      {sqlOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#070709]/85 backdrop-blur-xl p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="gala-card-gold relative w-full max-w-2xl rounded-3xl p-6">
            <div className="flex items-center justify-between gap-4 mb-4">
              <h2 className="font-display text-xl font-bold text-liquid-gold">
                Script SQL (Supabase)
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopySql}
                  className="btn-liquid-gold min-h-[38px] px-3.5 rounded-lg text-xs font-bold"
                >
                  {copiedSql ? 'Copiado!' : 'Copiar SQL'}
                </button>
                <button
                  type="button"
                  onClick={() => setSqlOpen(false)}
                  aria-label="Fechar"
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-white/5"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <pre className="max-h-96 overflow-auto rounded-xl bg-[#070709] border border-[#D4AF37]/25 p-4 text-xs font-mono-tabular text-slate-300">
              {schemaSql}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
