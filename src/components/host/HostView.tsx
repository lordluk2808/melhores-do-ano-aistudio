import { Database, QrCode, X } from 'lucide-react';
import { useState } from 'react';
import schemaSql from '../../../supabase/schema.sql?raw';
import { useCeremonyData } from '../../hooks/useCeremonyData';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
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
    // Start voting on the chosen category with a fresh round number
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

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Bar Contract: Zone 1 (Wordmark) — Zone 2 (3 nav tabs) — Zone 3 (1 Primary CTA) */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-[72px] flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('stage')}
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-amber-400 whitespace-nowrap shrink-0 text-left"
          >
            Melhores do Ano
          </button>

          <nav className="flex items-center gap-4 sm:gap-6 text-sm font-medium overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('stage')}
              className={`py-2 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                activeTab === 'stage'
                  ? 'border-amber-400 text-slate-50'
                  : 'border-transparent text-slate-400 hover:text-slate-100'
              }`}
            >
              Palco
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('participants')}
              className={`py-2 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                activeTab === 'participants'
                  ? 'border-amber-400 text-slate-50'
                  : 'border-transparent text-slate-400 hover:text-slate-100'
              }`}
            >
              Participantes
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('categories')}
              className={`py-2 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                activeTab === 'categories'
                  ? 'border-amber-400 text-slate-50'
                  : 'border-transparent text-slate-400 hover:text-slate-100'
              }`}
            >
              Categorias
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs sm:text-sm font-semibold hover:bg-amber-300 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <QrCode className="h-4 w-4" />
              <span>QR Code</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {loading || !eventState ? (
          <div className="flex min-h-[60vh] items-center justify-center text-sm text-slate-400">
            Conectando à cerimônia...
          </div>
        ) : activeTab === 'stage' ? (
          <CeremonyStage
            participants={participants}
            categories={categories}
            eventState={eventState}
            votes={votes}
            onStartCategory={handleStartCategory}
            onOpenParticipants={() => setActiveTab('participants')}
            onOpenQr={() => setQrOpen(true)}
            onRefresh={refreshAll}
          />
        ) : activeTab === 'participants' ? (
          <ParticipantsManager participants={participants} onRefresh={refreshAll} />
        ) : (
          <CategoriesManager
            categories={categories}
            participants={participants}
            onRefresh={refreshAll}
            onStartCategory={handleStartCategory}
          />
        )}
      </main>

      <footer className="border-t border-slate-900 py-4 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>Melhores do Ano da Família · Modo Apresentação</span>
          <button
            type="button"
            onClick={() => setSqlOpen(true)}
            className="inline-flex items-center gap-1.5 text-slate-400 hover:text-amber-300 transition-colors py-1"
          >
            <Database className="h-3.5 w-3.5" />
            <span>Ver Script SQL do Supabase</span>
          </button>
        </div>
      </footer>

      <QrCodeModal isOpen={qrOpen} onClose={() => setQrOpen(false)} voteUrl={voteUrl} />

      {sqlOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-2xl rounded-2xl bg-slate-900 border border-slate-800 p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-4 mb-4">
              <h2 className="font-display text-xl font-bold text-slate-100">
                Script SQL (Supabase)
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopySql}
                  className="min-h-[38px] px-3.5 rounded-lg bg-amber-400 text-slate-950 text-xs font-semibold hover:bg-amber-300"
                >
                  {copiedSql ? 'Copiado!' : 'Copiar SQL'}
                </button>
                <button
                  type="button"
                  onClick={() => setSqlOpen(false)}
                  aria-label="Fechar"
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <pre className="max-h-96 overflow-auto rounded-xl bg-slate-950 border border-slate-800 p-4 text-xs font-mono-tabular text-slate-300">
              {schemaSql}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
