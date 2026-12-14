import confetti from 'canvas-confetti';
import {
  ArrowRight,
  Award,
  Crown,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { playCountdownTick, playTieAlertSound, playWinnerFanfare } from '../../lib/sound';
import {
  CATEGORY_PACKS,
  type CategoryPackId,
  detectActiveCategoryPack,
} from '../../lib/defaultCategories';
import { applyCategoryBase, resetCompetitionToDefaults } from '../../lib/resetCompetition';
import { supabase } from '../../lib/supabase';
import familyTrophyImg from '../../assets/images/family_trophy_award_1797270919180.jpg';
import type { Category, EventState, Participant, Vote } from '../../types';
import { ParticipantAvatar } from '../ParticipantAvatar';
import { FinalPodium } from './FinalPodium';

interface CeremonyStageProps {
  participants: Participant[];
  categories: Category[];
  eventState: EventState;
  votes: Vote[];
  muted: boolean;
  onStartCategory: (categoryId: string) => Promise<void>;
  onOpenParticipants: () => void;
  onRefresh: () => Promise<void>;
}

function GalaEmblem() {
  return (
    <svg
      viewBox="0 0 64 64"
      className="h-12 w-12 text-[#D4AF37]"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="29" stroke="url(#goldEmblemGrad)" strokeWidth="1.5" strokeOpacity="0.65" />
      <path
        d="M32 13L35.9 23.4L47 24.1L38.3 31.1L41.1 42L32 35.8L22.9 42L25.7 31.1L17 24.1L28.1 23.4L32 13Z"
        stroke="url(#goldEmblemGrad)"
        strokeWidth="1.8"
        fill="rgba(212, 175, 55, 0.16)"
      />
      <path
        d="M15 41C18.5 47.5 24.8 51.5 32 51.5C39.2 51.5 45.5 47.5 49 41"
        stroke="url(#goldEmblemGrad)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <defs>
        <linearGradient id="goldEmblemGrad" x1="10" y1="10" x2="54" y2="54" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F3E5AB" />
          <stop offset="0.5" stopColor="#D4AF37" />
          <stop offset="1" stopColor="#FBBF24" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function CircularVoteGauge({ received, total }: { received: number; total: number }) {
  const radius = 78;
  const circumference = 2 * Math.PI * radius;
  const ratio = total > 0 ? Math.min(1, received / total) : 0;
  const dashOffset = circumference * (1 - ratio);

  return (
    <div className="relative mx-auto flex h-48 w-48 items-center justify-center">
      <svg className="h-full w-full -rotate-90 drop-shadow-[0_0_24px_rgba(212,175,55,0.28)]" viewBox="0 0 180 180">
        <defs>
          <linearGradient id="voteRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F3E5AB" />
            <stop offset="50%" stopColor="#D4AF37" />
            <stop offset="100%" stopColor="#FBBF24" />
          </linearGradient>
        </defs>
        <circle
          cx="90"
          cy="90"
          r={radius}
          fill="none"
          stroke="rgba(212, 175, 55, 0.16)"
          strokeWidth="10"
        />
        <circle
          cx="90"
          cy="90"
          r={radius}
          fill="none"
          stroke="url(#voteRingGrad)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <div className="font-mono-tabular text-4xl font-bold text-liquid-gold">
          {received}
          <span className="text-xl font-normal text-slate-400">/{total}</span>
        </div>
        <span className="mt-1 text-[11px] font-medium uppercase tracking-[0.18em] text-[#F3E5AB]/80">
          {received === 1 ? 'voto na urna' : 'votos na urna'}
        </span>
      </div>
    </div>
  );
}

export function CeremonyStage({
  participants,
  categories,
  eventState,
  votes,
  muted,
  onStartCategory,
  onOpenParticipants,
  onRefresh,
}: CeremonyStageProps) {
  const [selectedLobbyCategoryId, setSelectedLobbyCategoryId] = useState<string>('');
  const [countdown, setCountdown] = useState<number>(3);
  const [tieRoundActive, setTieRoundActive] = useState<boolean>(false);
  const [stageNotice, setStageNotice] = useState<string | null>(null);
  const [trophyFailed, setTrophyFailed] = useState(false);
  const [confirmNewCompetition, setConfirmNewCompetition] = useState(false);
  const [resettingCompetition, setResettingCompetition] = useState(false);
  const [showLobbyFromPodium, setShowLobbyFromPodium] = useState(false);
  const [switchingBase, setSwitchingBase] = useState<CategoryPackId | null>(null);
  const [resetPackId, setResetPackId] = useState<CategoryPackId>('meme');

  const pendingWinnerRef = useRef<{ winnerId: string; voteCount: number } | null>(null);
  const lastCelebratedKeyRef = useRef<string>('');
  const lastTieAlertKeyRef = useRef<string>('');

  const voteUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/votar` : '/votar';

  const participantMap = useMemo(
    () => new Map(participants.map((p) => [p.id, p])),
    [participants]
  );

  const activeCategory = useMemo(
    () => categories.find((c) => c.id === eventState.active_category_id) || null,
    [categories, eventState.active_category_id]
  );

  const nextUnwonCategory = useMemo(
    () => categories.find((c) => !c.winner_id) || categories[0] || null,
    [categories]
  );

  useEffect(() => {
    if (!selectedLobbyCategoryId && nextUnwonCategory) {
      setSelectedLobbyCategoryId(nextUnwonCategory.id);
    } else if (
      selectedLobbyCategoryId &&
      !categories.some((c) => c.id === selectedLobbyCategoryId)
    ) {
      setSelectedLobbyCategoryId(nextUnwonCategory?.id || '');
    }
  }, [categories, nextUnwonCategory, selectedLobbyCategoryId]);

  const currentRoundVotes = useMemo(() => {
    if (!eventState.active_category_id) return [];
    return votes.filter(
      (v) =>
        v.category_id === eventState.active_category_id &&
        v.round === (eventState.round || 1)
    );
  }, [votes, eventState.active_category_id, eventState.round]);

  const missingVoters = useMemo(() => {
    const votedIds = new Set(currentRoundVotes.map((v) => v.voter_id));
    return participants.filter((p) => !votedIds.has(p.id));
  }, [currentRoundVotes, participants]);

  const tiedParticipants = useMemo(() => {
    return (eventState.tied_candidates || [])
      .map((id) => participantMap.get(id))
      .filter((p): p is Participant => Boolean(p));
  }, [eventState.tied_candidates, participantMap]);

  useEffect(() => {
    if (eventState.status !== 'tie_breaker') {
      setTieRoundActive(false);
    } else {
      const tieKey = `${eventState.active_category_id}-${eventState.round}`;
      if (lastTieAlertKeyRef.current !== tieKey) {
        lastTieAlertKeyRef.current = tieKey;
        setTieRoundActive(false);
        playTieAlertSound(muted);
      }
    }
  }, [eventState.status, eventState.active_category_id, eventState.round, muted]);

  // 3-second dramatic countdown when entering 'revealing'
  useEffect(() => {
    if (eventState.status !== 'revealing') return;

    setCountdown(3);
    playCountdownTick(3, muted);

    const t2 = setTimeout(() => {
      setCountdown(2);
      playCountdownTick(2, muted);
    }, 1000);

    const t1 = setTimeout(() => {
      setCountdown(1);
      playCountdownTick(1, muted);
    }, 2000);

    const tDone = setTimeout(async () => {
      if (!supabase || !activeCategory) return;

      let winnerData = pendingWinnerRef.current;
      if (!winnerData) {
        const tally = new Map<string, number>();
        currentRoundVotes.forEach((v) => {
          tally.set(v.candidate_id, (tally.get(v.candidate_id) || 0) + 1);
        });
        const sorted = [...tally.entries()].sort((a, b) => b[1] - a[1]);
        if (sorted[0]) {
          winnerData = { winnerId: sorted[0][0], voteCount: sorted[0][1] };
        }
      }

      if (winnerData) {
        await supabase
          .from('categories')
          .update({
            winner_id: winnerData.winnerId,
            winner_votes: winnerData.voteCount,
          })
          .eq('id', activeCategory.id);
      }

      await supabase
        .from('event_state')
        .update({
          status: 'winner',
          updated_at: new Date().toISOString(),
        })
        .eq('id', 1);

      pendingWinnerRef.current = null;
      await onRefresh();
    }, 3000);

    return () => {
      clearTimeout(t2);
      clearTimeout(t1);
      clearTimeout(tDone);
    };
  }, [eventState.status, activeCategory, currentRoundVotes, muted, onRefresh]);

  // Intense metallic gold, silver & champagne confetti + fanfare on 'winner'
  useEffect(() => {
    if (eventState.status !== 'winner' || !activeCategory) return;
    const key = `${activeCategory.id}-${activeCategory.winner_id}-${eventState.round}`;
    if (lastCelebratedKeyRef.current === key) return;
    lastCelebratedKeyRef.current = key;

    playWinnerFanfare(muted);

    const metallicColors = ['#F3E5AB', '#D4AF37', '#FBBF24', '#E2E8F0', '#FFFFFF'];
    confetti({
      particleCount: 130,
      spread: 88,
      origin: { y: 0.56 },
      colors: metallicColors,
    });

    const burstTimer1 = setTimeout(() => {
      confetti({
        particleCount: 75,
        angle: 60,
        spread: 62,
        origin: { x: 0.1, y: 0.65 },
        colors: metallicColors,
      });
      confetti({
        particleCount: 75,
        angle: 120,
        spread: 62,
        origin: { x: 0.9, y: 0.65 },
        colors: metallicColors,
      });
    }, 280);

    const burstTimer2 = setTimeout(() => {
      confetti({
        particleCount: 60,
        spread: 100,
        origin: { y: 0.35 },
        colors: metallicColors,
      });
    }, 760);

    return () => {
      clearTimeout(burstTimer1);
      clearTimeout(burstTimer2);
    };
  }, [eventState.status, activeCategory, eventState.round, muted]);

  const handleCloseVotingAndReveal = async () => {
    if (!supabase || !activeCategory) return;
    setStageNotice(null);

    const { data: freshVotes, error } = await supabase
      .from('votes')
      .select('*')
      .eq('category_id', activeCategory.id)
      .eq('round', eventState.round || 1);

    if (error) {
      setStageNotice(error.message);
      return;
    }

    const roundVotes = (freshVotes as Vote[]) || [];
    if (roundVotes.length === 0) {
      setStageNotice('Nenhum voto entrou na urna ainda. Aguarde pelo menos 1 voto.');
      return;
    }

    const eligibleSet =
      eventState.status === 'tie_breaker' && eventState.tied_candidates.length > 0
        ? new Set(eventState.tied_candidates)
        : null;

    const counts = new Map<string, number>();
    roundVotes.forEach((v) => {
      if (eligibleSet && !eligibleSet.has(v.candidate_id)) return;
      counts.set(v.candidate_id, (counts.get(v.candidate_id) || 0) + 1);
    });

    let maxVotes = 0;
    counts.forEach((count) => {
      if (count > maxVotes) maxVotes = count;
    });

    const topCandidateIds = [...counts.entries()]
      .filter(([, count]) => count === maxVotes)
      .map(([candidateId]) => candidateId);

    if (topCandidateIds.length > 1) {
      await supabase
        .from('event_state')
        .update({
          status: 'tie_breaker',
          tied_candidates: topCandidateIds,
          round: (eventState.round || 1) + 1,
          updated_at: new Date().toISOString(),
        })
        .eq('id', 1);

      await onRefresh();
      return;
    }

    const winnerId = topCandidateIds[0];
    pendingWinnerRef.current = { winnerId, voteCount: maxVotes };

    await supabase
      .from('event_state')
      .update({
        status: 'revealing',
        tied_candidates: [],
        updated_at: new Date().toISOString(),
      })
      .eq('id', 1);

    await onRefresh();
  };

  const handleReturnToLobby = async () => {
    if (!supabase) return;
    setStageNotice(null);
    await supabase
      .from('event_state')
      .update({
        status: 'lobby',
        active_category_id: null,
        tied_candidates: [],
        round: 1,
        updated_at: new Date().toISOString(),
      })
      .eq('id', 1);
    await onRefresh();
  };

  const handleNextCategory = async () => {
    const remaining = categories.filter((c) => !c.winner_id && c.id !== activeCategory?.id);
    if (remaining.length > 0) {
      await onStartCategory(remaining[0].id);
    } else {
      await handleReturnToLobby();
    }
  };

  const winnerParticipant = activeCategory?.winner_id
    ? participantMap.get(activeCategory.winner_id) || null
    : null;

  const wonCount = categories.filter((c) => Boolean(c.winner_id)).length;
  const allCompleted = categories.length > 0 && wonCount === categories.length;
  const activePack = detectActiveCategoryPack(categories);
  const canSwitchBaseOnStage = wonCount === 0 && votes.length === 0;

  const handleStageBaseSwitch = async (packId: CategoryPackId) => {
    if (!canSwitchBaseOnStage || activePack === packId || switchingBase !== null) return;
    setSwitchingBase(packId);
    try {
      await applyCategoryBase(packId);
      setSelectedLobbyCategoryId('');
      await onRefresh();
    } finally {
      setSwitchingBase(null);
    }
  };

  useEffect(() => {
    if (eventState.status !== 'lobby') {
      setShowLobbyFromPodium(false);
    }
  }, [eventState.status]);

  return (
    <div className="relative min-h-[calc(100vh-73px)] overflow-hidden">
      <div className="relative z-10 mx-auto max-w-6xl px-4 pt-5 pb-10 sm:px-6 sm:pt-7 lg:px-8">
        {/* ================= PÓDIO FINAL (TODAS AS CATEGORIAS VOTADAS) ================= */}
        {eventState.status === 'lobby' &&
        allCompleted &&
        !showLobbyFromPodium &&
        participants.length > 0 ? (
          <FinalPodium
            participants={participants}
            categories={categories}
            votes={votes}
            muted={muted}
            onShowLobby={() => setShowLobbyFromPodium(true)}
            onRefresh={onRefresh}
          />
        ) : eventState.status === 'lobby' && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="space-y-12"
          >
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-7 space-y-5">
                <div className="flex items-center gap-3.5">
                  <GalaEmblem />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
                      Ato I · O Tapete Vermelho
                    </p>
                    <p className="text-xs tracking-[0.14em] text-[#F3E5AB]/75">
                      Edição Exclusiva em Família
                    </p>
                  </div>
                </div>

                <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-wide text-liquid-gold leading-[1.08] [text-wrap:balance]">
                  Melhores do Ano
                </h1>

                <p className="text-base sm:text-lg text-slate-300 max-w-xl leading-relaxed tracking-wide">
                  Bem-vindos à grande noite da família. Peça para todos escanearem o Convite VIP ao lado pelo celular e inicie a primeira categoria quando a plateia estiver pronta.
                </p>

                {participants.length < 2 ? (
                  <div className="gala-card-gold rounded-3xl p-6 space-y-4">
                    <p className="text-sm text-[#F3E5AB] font-medium">
                      Aguardando pelo menos 2 familiares no tapete vermelho para abrir as urnas.
                    </p>
                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={onOpenParticipants}
                        className="btn-liquid-gold shimmer-gold min-h-[46px] px-5 py-2.5 rounded-xl text-sm font-bold transition-all inline-flex items-center gap-2 whitespace-nowrap"
                      >
                        <Users className="h-4 w-4" />
                        <span>Gerenciar Participantes</span>
                      </button>
                    </div>
                  </div>
                ) : categories.length === 0 ? (
                  <div className="gala-card rounded-2xl p-5 text-sm text-slate-300">
                    Nenhuma categoria encontrada. Crie ou restaure as categorias na aba Categorias.
                  </div>
                ) : (
                  <div className="gala-card-gold rounded-3xl p-6 space-y-4">
                    {canSwitchBaseOnStage && (
                      <div className="pb-3 border-b border-[#D4AF37]/20">
                        <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#F3E5AB]/80 mb-2">
                          Base da Cerimônia:
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          {(['meme', 'recognition'] as CategoryPackId[]).map((packId) => {
                            const isSelected = activePack === packId;
                            return (
                              <button
                                key={packId}
                                type="button"
                                disabled={switchingBase !== null || isSelected}
                                onClick={() => handleStageBaseSwitch(packId)}
                                className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold transition-all text-center ${
                                  isSelected
                                    ? 'btn-liquid-gold'
                                    : 'gala-card text-slate-300 hover:text-[#F3E5AB] hover:border-[#D4AF37]/50'
                                }`}
                              >
                                {switchingBase === packId
                                  ? 'Carregando...'
                                  : CATEGORY_PACKS[packId].shortName}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="lobby-category-select"
                        className="block text-xs font-medium uppercase tracking-[0.14em] text-[#F3E5AB]/80 mb-2.5"
                      >
                        {allCompleted
                          ? 'Cerimônia concluída — escolha uma categoria para repetir:'
                          : 'Próxima categoria em cartaz:'}
                      </label>
                      <select
                        id="lobby-category-select"
                        value={selectedLobbyCategoryId}
                        onChange={(e) => setSelectedLobbyCategoryId(e.target.value)}
                        className="w-full min-h-[48px] rounded-xl bg-[#070709]/90 border border-[#D4AF37]/35 px-4 py-2.5 text-sm font-medium text-[#F3E5AB] focus:border-[#FBBF24] focus:outline-none"
                      >
                        {categories.map((cat, idx) => (
                          <option key={cat.id} value={cat.id}>
                            {String(idx + 1).padStart(2, '0')}. {cat.title}
                            {cat.winner_id ? ' (Premiada)' : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          selectedLobbyCategoryId && onStartCategory(selectedLobbyCategoryId)
                        }
                        className="btn-liquid-gold shimmer-gold min-h-[50px] px-7 py-3 rounded-xl text-base font-bold active:scale-[0.98] transition-all inline-flex items-center gap-2.5 whitespace-nowrap"
                      >
                        <Play className="h-5 w-5 fill-current" />
                        <span>Iniciar Categoria</span>
                      </button>

                      {allCompleted && (
                        <button
                          type="button"
                          onClick={() => setShowLobbyFromPodium(false)}
                          className="gala-card min-h-[50px] px-5 py-3 rounded-xl text-sm font-semibold text-[#F3E5AB] hover:border-[#D4AF37] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                        >
                          <Trophy className="h-4 w-4 text-[#D4AF37]" />
                          <span>Voltar ao Pódio Final</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Convite VIP com QR Code Dourado */}
              <div className="lg:col-span-5 flex justify-center">
                <div className="gala-card-gold w-full max-w-sm rounded-3xl p-6 sm:p-7 text-center flex flex-col items-center">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#D4AF37]">
                    Convite VIP
                  </span>
                  <h2 className="mt-1 font-display text-xl font-bold text-[#F3E5AB]">
                    Credencial do Celular
                  </h2>
                  <p className="mt-1 text-xs text-slate-300 tracking-wide">
                    Escaneie para entrar no tapete vermelho
                  </p>

                  <div className="mt-5 rounded-2xl bg-[#F3E5AB] p-4 shadow-[0_0_32px_rgba(212,175,55,0.28)] ring-2 ring-[#D4AF37]">
                    <QRCodeSVG
                      value={voteUrl}
                      size={184}
                      level="M"
                      bgColor="#F3E5AB"
                      fgColor="#070709"
                    />
                  </div>

                  <p className="mt-4 text-[11px] font-mono-tabular text-[#F3E5AB]/70 truncate max-w-full">
                    {voteUrl}
                  </p>
                </div>
              </div>
            </div>

            {/* Desfile no Tapete Vermelho (Retratos dos Familiares) */}
            {participants.length > 0 && (
              <div className="border-t border-[#D4AF37]/20 pt-9">
                <div className="flex items-end justify-between gap-4 mb-6">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
                      Estrelas da Noite
                    </p>
                    <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-liquid-gold">
                      Desfile no Tapete Vermelho
                    </h2>
                  </div>
                  <span className="text-xs tracking-wider text-slate-400 tabular-nums">
                    {participants.length} {participants.length === 1 ? 'presença confirmada' : 'presenças confirmadas'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {participants.map((p) => (
                    <div
                      key={p.id}
                      className="gala-card overflow-hidden rounded-2xl flex flex-col transition-transform duration-300 hover:-translate-y-1"
                    >
                      <div className="relative">
                        <ParticipantAvatar name={p.name} avatarUrl={p.avatar_url} shape="portrait" />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#121218] to-transparent" />
                      </div>
                      <div className="px-3.5 py-3 text-center">
                        <p className="font-display text-sm font-bold text-[#F3E5AB] truncate">
                          {p.name}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Hall dos Premiados da Noite */}
            {wonCount > 0 && (
              <div className="border-t border-[#D4AF37]/20 pt-9">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
                      Galeria da Academia
                    </p>
                    <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-liquid-gold">
                      Campeões Consagrados
                    </h2>
                  </div>

                  {confirmNewCompetition ? (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-rose-950/60 border border-rose-500/40 px-3.5 py-2">
                      <span className="text-xs text-rose-200">
                        Resetar tudo e iniciar nova competição com:
                      </span>
                      <select
                        aria-label="Base da nova competição"
                        value={resetPackId}
                        onChange={(e) => setResetPackId(e.target.value as CategoryPackId)}
                        className="min-h-[34px] rounded-lg bg-[#070709] border border-rose-400/40 px-2.5 text-xs text-[#F3E5AB] focus:outline-none"
                      >
                        <option value="meme">10 Categorias Meme</option>
                        <option value="recognition">10 Reconhecimentos</option>
                      </select>
                      <button
                        type="button"
                        disabled={resettingCompetition}
                        onClick={async () => {
                          setResettingCompetition(true);
                          try {
                            await resetCompetitionToDefaults(resetPackId);
                            setConfirmNewCompetition(false);
                            await onRefresh();
                          } finally {
                            setResettingCompetition(false);
                          }
                        }}
                        className="min-h-[36px] px-3 rounded-lg bg-rose-500 text-white text-xs font-semibold hover:bg-rose-400 whitespace-nowrap"
                      >
                        {resettingCompetition ? 'Resetando...' : 'Confirmar Nova Competição'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmNewCompetition(false)}
                        className="min-h-[36px] px-2 text-xs text-slate-300 hover:text-white"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (activePack === 'meme' || activePack === 'recognition') {
                          setResetPackId(activePack);
                        }
                        setConfirmNewCompetition(true);
                      }}
                      className="gala-card min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold text-[#F3E5AB] hover:border-rose-400/60 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-[#D4AF37]" />
                      <span>Nova Competição (Resetar Tudo)</span>
                    </button>
                  )}
                </div>
                <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {categories
                    .filter((c) => Boolean(c.winner_id))
                    .map((cat) => {
                      const champ = cat.winner_id ? participantMap.get(cat.winner_id) : null;
                      if (!champ) return null;
                      return (
                        <div
                          key={cat.id}
                          className="gala-card-gold rounded-2xl p-4 flex items-center gap-4"
                        >
                          <ParticipantAvatar
                            name={champ.name}
                            avatarUrl={champ.avatar_url}
                            size="lg"
                            goldFrame
                          />
                          <div className="min-w-0">
                            <p className="text-xs tracking-wide text-[#D4AF37] font-medium truncate">
                              {cat.title}
                            </p>
                            <p className="mt-0.5 font-display text-lg font-bold text-[#F3E5AB] truncate">
                              {champ.name}
                            </p>
                            {typeof cat.winner_votes === 'number' && (
                              <p className="text-xs text-slate-400 tabular-nums">
                                {cat.winner_votes} {cat.winner_votes === 1 ? 'voto' : 'votos'}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}
          </motion.div>
        )}

        {/* ================= ATO II: A VOTAÇÃO (TENSÃO & ELEGÂNCIA) ================= */}
        {eventState.status === 'voting' && activeCategory && (
          <motion.div
            key={activeCategory.id}
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="mx-auto max-w-3xl text-center py-6 sm:py-10"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[#D4AF37]">
              Ato II · Urnas Abertas
            </p>
            <h1 className="mt-3 font-display text-4xl sm:text-5xl lg:text-6xl font-bold text-liquid-gold leading-tight [text-wrap:balance]">
              {activeCategory.title}
            </h1>
            {activeCategory.description && (
              <p className="mt-3 text-base sm:text-lg tracking-[0.06em] text-slate-300 max-w-2xl mx-auto">
                {activeCategory.description}
              </p>
            )}

            <div className="gala-card-gold mt-10 rounded-3xl p-7 sm:p-10 space-y-6">
              <CircularVoteGauge
                received={currentRoundVotes.length}
                total={participants.length}
              />

              {participants.length > 0 && (
                <div className="space-y-1.5 max-w-xl mx-auto">
                  {missingVoters.length > 0 ? (
                    <>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
                        Falta votar ({missingVoters.length})
                      </p>
                      <p className="text-sm tracking-wide text-[#F3E5AB] leading-relaxed">
                        {missingVoters.map((p) => p.name).join(' · ')}
                      </p>
                    </>
                  ) : (
                    <p className="text-xs font-medium tracking-wider uppercase text-[#F3E5AB]/90">
                      Todos os participantes já votaram!
                    </p>
                  )}
                </div>
              )}

              {stageNotice && (
                <p className="text-sm text-rose-300" role="alert">
                  {stageNotice}
                </p>
              )}

              <div className="pt-2 flex flex-wrap items-center justify-center gap-3.5">
                <button
                  type="button"
                  onClick={handleCloseVotingAndReveal}
                  className="btn-liquid-gold shimmer-gold min-h-[52px] px-7 py-3.5 rounded-xl text-base font-bold active:scale-[0.98] transition-all inline-flex items-center gap-2.5 whitespace-nowrap"
                >
                  <Trophy className="h-5 w-5" />
                  <span>Encerrar Votação e Revelar</span>
                </button>

                <button
                  type="button"
                  onClick={handleReturnToLobby}
                  className="gala-card min-h-[52px] px-5 py-3.5 rounded-xl text-sm font-medium text-slate-300 hover:text-[#F3E5AB] transition-colors whitespace-nowrap"
                >
                  Voltar ao Tapete Vermelho
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {/* ================= ATO III (A): EMPATE TÉCNICO NA ACADEMIA ================= */}
        {eventState.status === 'tie_breaker' && activeCategory && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35 }}
            className="mx-auto max-w-5xl text-center py-4 sm:py-8"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-[#FBBF24]">
              {activeCategory.title}
            </p>
            <h1 className="mt-2 font-display text-4xl sm:text-6xl font-extrabold tracking-wide text-liquid-gold">
              EMPATE TÉCNICO NA ACADEMIA!
            </h1>
            <p className="mt-3 text-base sm:text-lg text-slate-200 max-w-xl mx-auto tracking-wide">
              Os celulares já desbloquearam a cédula decisiva exclusivamente entre os finalistas empatados.
            </p>

            {/* Frente a Frente (Estilo Versus com Faíscas Douradas) */}
            <div className="mt-10 flex flex-wrap items-center justify-center gap-4 sm:gap-6">
              {tiedParticipants.map((candidate, idx) => (
                <div key={candidate.id} className="flex items-center gap-4 sm:gap-6">
                  <motion.div
                    initial={{ y: 16, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: idx * 0.1 }}
                    className="gala-card-gold overflow-hidden rounded-3xl w-44 sm:w-56 flex flex-col"
                  >
                    <div className="relative">
                      <ParticipantAvatar
                        name={candidate.name}
                        avatarUrl={candidate.avatar_url}
                        shape="portrait"
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#121218] to-transparent" />
                    </div>
                    <div className="px-4 py-4">
                      <h2 className="font-display text-xl font-bold text-[#F3E5AB] truncate">
                        {candidate.name}
                      </h2>
                    </div>
                  </motion.div>

                  {idx < tiedParticipants.length - 1 && (
                    <div className="flex flex-col items-center justify-center gap-1 text-[#FBBF24]">
                      <Sparkles className="h-6 w-6 text-[#F3E5AB]" />
                      <span className="font-display text-2xl sm:text-3xl font-extrabold tracking-widest text-liquid-gold">
                        VS
                      </span>
                      <Sparkles className="h-6 w-6 text-[#D4AF37]" />
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="gala-card-gold mt-10 rounded-3xl p-6 sm:p-8 max-w-xl mx-auto">
              {!tieRoundActive ? (
                <div className="space-y-4">
                  <p className="text-sm text-slate-300 tracking-wide">
                    Inicie o painel ao vivo para acompanhar a contagem do desempate na TV.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTieRoundActive(true)}
                    className="btn-liquid-gold shimmer-gold min-h-[50px] px-7 py-3 rounded-xl text-base font-bold transition-all inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    <Play className="h-5 w-5 fill-current" />
                    <span>Iniciar Rodada de Desempate</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-5">
                  <CircularVoteGauge
                    received={currentRoundVotes.length}
                    total={participants.length}
                  />
                  {participants.length > 0 && (
                    <div className="space-y-1">
                      {missingVoters.length > 0 ? (
                        <>
                          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
                            Falta votar no desempate ({missingVoters.length})
                          </p>
                          <p className="text-sm tracking-wide text-[#F3E5AB] leading-relaxed">
                            {missingVoters.map((p) => p.name).join(' · ')}
                          </p>
                        </>
                      ) : (
                        <p className="text-xs font-medium tracking-wider uppercase text-[#F3E5AB]/90">
                          Todos os participantes já votaram no desempate!
                        </p>
                      )}
                    </div>
                  )}
                  {stageNotice && (
                    <p className="text-sm text-rose-300" role="alert">
                      {stageNotice}
                    </p>
                  )}
                  <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={handleCloseVotingAndReveal}
                      className="btn-liquid-gold shimmer-gold min-h-[50px] px-6 py-3 rounded-xl text-base font-bold transition-all inline-flex items-center gap-2 whitespace-nowrap"
                    >
                      <Trophy className="h-5 w-5" />
                      <span>Encerrar Desempate e Revelar</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleReturnToLobby}
                      className="gala-card min-h-[50px] px-4 py-3 rounded-xl text-sm font-medium text-slate-300 hover:text-[#F3E5AB] whitespace-nowrap"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}

        {/* ================= ATO III (B): CONTAGEM REGRESSIVA ================= */}
        {eventState.status === 'revealing' && activeCategory && (
          <div className="mx-auto max-w-2xl text-center py-14 sm:py-20">
            <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[#D4AF37]">
              {activeCategory.title}
            </p>
            <h2 className="mt-3 font-display text-2xl sm:text-4xl font-bold text-[#F3E5AB]">
              E o prêmio vai para...
            </h2>

            <motion.div
              key={countdown}
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.25 }}
              className="mt-8 font-display text-[8.5rem] sm:text-[11rem] leading-none font-extrabold text-liquid-gold drop-shadow-[0_0_48px_rgba(212,175,55,0.45)] tabular-nums"
            >
              {countdown}
            </motion.div>
          </div>
        )}

        {/* ================= ATO III (C): GRANDE CAMPEÃO ================= */}
        {eventState.status === 'winner' && activeCategory && winnerParticipant && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="mx-auto max-w-5xl text-center py-4 sm:py-6"
          >
            <div className="inline-flex items-center gap-2 text-[#D4AF37]">
              <Crown className="h-5 w-5" />
              <span className="text-xs font-semibold uppercase tracking-[0.26em]">
                Grande Campeão da Academia
              </span>
            </div>

            <h1 className="mt-2 font-display text-3xl sm:text-5xl font-bold text-[#F3E5AB] [text-wrap:balance]">
              {activeCategory.title}
            </h1>
            {activeCategory.description && (
              <p className="mt-2 text-sm sm:text-base tracking-wide text-slate-300">
                {activeCategory.description}
              </p>
            )}

            <div className="gala-card-gold mt-8 rounded-3xl p-7 sm:p-10 grid grid-cols-1 gap-8 md:grid-cols-12 md:items-center">
              <div className="md:col-span-6 flex flex-col items-center">
                <div className="shimmer-gold relative rounded-full p-1.5 bg-gradient-to-br from-[#F3E5AB] via-[#D4AF37] to-[#FBBF24] shadow-[0_0_52px_rgba(212,175,55,0.4)]">
                  <ParticipantAvatar
                    name={winnerParticipant.name}
                    avatarUrl={winnerParticipant.avatar_url}
                    size="hero"
                    className="ring-4 ring-[#070709]"
                  />
                  <div className="btn-liquid-gold absolute -bottom-2 -right-2 flex h-14 w-14 items-center justify-center rounded-full shadow-xl ring-4 ring-[#070709]">
                    <Award className="h-7 w-7" />
                  </div>
                </div>

                <h2 className="mt-7 font-display text-4xl sm:text-5xl font-extrabold text-liquid-gold">
                  {winnerParticipant.name}
                </h2>

                <p className="mt-3 text-base text-slate-300 tabular-nums tracking-wide">
                  Consagrado com{' '}
                  <span className="font-bold text-[#F3E5AB]">
                    {activeCategory.winner_votes ?? 0}
                  </span>{' '}
                  {(activeCategory.winner_votes ?? 0) === 1 ? 'voto' : 'votos'}
                </p>
              </div>

              <div className="md:col-span-6 flex flex-col items-center justify-center">
                <div className="shimmer-gold relative w-64 sm:w-72 lg:w-[21rem] aspect-[3/4] rounded-3xl overflow-hidden border border-[#D4AF37]/55 shadow-[0_0_54px_rgba(212,175,55,0.28)]">
                  {!trophyFailed ? (
                    <img
                      src={familyTrophyImg}
                      alt="Troféu dourado oficial da família com árvore e coração em ouro"
                      onError={() => setTrophyFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center bg-[#070709] text-[#D4AF37]">
                      <Trophy className="h-24 w-24" />
                    </div>
                  )}
                </div>
                <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37]/85">
                  Troféu Oficial da Família
                </p>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <button
                type="button"
                onClick={handleNextCategory}
                className="btn-liquid-gold shimmer-gold min-h-[50px] px-7 py-3 rounded-xl text-base font-bold transition-all inline-flex items-center gap-2 whitespace-nowrap"
              >
                <span>
                  {categories.some((c) => !c.winner_id && c.id !== activeCategory.id)
                    ? 'Próxima Categoria'
                    : 'Ver Pódio Final'}
                </span>
                <ArrowRight className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={() => onStartCategory(activeCategory.id)}
                className="gala-card min-h-[50px] px-5 py-3 rounded-xl text-sm font-medium text-slate-200 hover:text-[#F3E5AB] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4 text-[#D4AF37]" />
                <span>Reabrir Votação</span>
              </button>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
