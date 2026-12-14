import confetti from 'canvas-confetti';
import {
  ArrowRight,
  Crown,
  Play,
  QrCode,
  RotateCcw,
  Scale,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { playCountdownTick, playTieAlertSound, playWinnerFanfare } from '../../lib/sound';
import { supabase } from '../../lib/supabase';
import type { Category, EventState, Participant, Vote } from '../../types';
import { ParticipantAvatar } from '../ParticipantAvatar';

const STAGE_BACKDROP_SRC = '/src/assets/images/gala_stage_backdrop_1797257014673.jpg';
const TROPHY_STATUE_SRC = '/src/assets/images/golden_trophy_statue_1797257015598.jpg';

interface CeremonyStageProps {
  participants: Participant[];
  categories: Category[];
  eventState: EventState;
  votes: Vote[];
  onStartCategory: (categoryId: string) => Promise<void>;
  onOpenParticipants: () => void;
  onOpenQr: () => void;
  onRefresh: () => Promise<void>;
}

export function CeremonyStage({
  participants,
  categories,
  eventState,
  votes,
  onStartCategory,
  onOpenParticipants,
  onOpenQr,
  onRefresh,
}: CeremonyStageProps) {
  const [selectedLobbyCategoryId, setSelectedLobbyCategoryId] = useState<string>('');
  const [muted, setMuted] = useState<boolean>(false);
  const [countdown, setCountdown] = useState<number>(3);
  const [tieRoundActive, setTieRoundActive] = useState<boolean>(false);
  const [stageNotice, setStageNotice] = useState<string | null>(null);
  const [backdropFailed, setBackdropFailed] = useState(false);
  const [trophyFailed, setTrophyFailed] = useState(false);

  const pendingWinnerRef = useRef<{ winnerId: string; voteCount: number } | null>(null);
  const lastCelebratedKeyRef = useRef<string>('');
  const lastTieAlertKeyRef = useRef<string>('');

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

  const votersWhoVotedNames = useMemo(() => {
    return currentRoundVotes
      .map((v) => participantMap.get(v.voter_id)?.name)
      .filter((n): n is string => Boolean(n));
  }, [currentRoundVotes, participantMap]);

  const tiedParticipants = useMemo(() => {
    return (eventState.tied_candidates || [])
      .map((id) => participantMap.get(id))
      .filter((p): p is Participant => Boolean(p));
  }, [eventState.tied_candidates, participantMap]);

  // Reset tieRoundActive when status leaves tie_breaker or round changes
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
        // Recompute from currentRoundVotes in case Host reloaded mid-reveal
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

  // Fire golden confetti and fanfare when entering 'winner'
  useEffect(() => {
    if (eventState.status !== 'winner' || !activeCategory) return;
    const key = `${activeCategory.id}-${activeCategory.winner_id}-${eventState.round}`;
    if (lastCelebratedKeyRef.current === key) return;
    lastCelebratedKeyRef.current = key;

    playWinnerFanfare(muted);

    const colors = ['#fbbf24', '#f59e0b', '#fde68a', '#ffffff', '#d97706'];
    confetti({
      particleCount: 110,
      spread: 80,
      origin: { y: 0.58 },
      colors,
    });

    const burstTimer = setTimeout(() => {
      confetti({
        particleCount: 65,
        angle: 60,
        spread: 58,
        origin: { x: 0.12, y: 0.65 },
        colors,
      });
      confetti({
        particleCount: 65,
        angle: 120,
        spread: 58,
        origin: { x: 0.88, y: 0.65 },
        colors,
      });
    }, 320);

    return () => clearTimeout(burstTimer);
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
      setStageNotice('Nenhum voto foi registrado nesta rodada ainda. Aguarde pelo menos 1 voto.');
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
      // Scenario 1: Tie at 1st place -> transition to tie_breaker with new round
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

    // Scenario 2: Single top-1 winner -> 3-second countdown reveal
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

  return (
    <div className="relative min-h-[calc(100vh-73px)] overflow-hidden bg-slate-950">
      {/* Stage atmospheric backdrop */}
      {!backdropFailed && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <img
            src={STAGE_BACKDROP_SRC}
            alt="Palco da premiação Melhores do Ano da Família"
            referrerPolicy="no-referrer"
            onError={() => setBackdropFailed(true)}
            className="h-full w-full object-cover opacity-30 scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-slate-950/75 via-slate-950/80 to-slate-950" />
        </div>
      )}

      {/* Stage subtle sound control */}
      <div className="relative z-10 mx-auto max-w-6xl px-4 pt-5 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-xs text-slate-400 tabular-nums">
          <span>
            {participants.length} {participants.length === 1 ? 'participante' : 'participantes'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {wonCount} de {categories.length} categorias reveladas
          </span>
        </div>

        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-label={muted ? 'Ativar som da cerimônia' : 'Silenciar som da cerimônia'}
          className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-900/80 border border-slate-800 text-xs text-slate-300 hover:text-amber-300 transition-colors flex items-center gap-2 whitespace-nowrap"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-amber-400" />}
          <span className="hidden sm:inline">{muted ? 'Som desligado' : 'Efeitos sonoros ativos'}</span>
        </button>
      </div>

      <div className="relative z-10 mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        {/* ================= LOBBY STATE ================= */}
        {eventState.status === 'lobby' && (
          <div className="py-4">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-7 space-y-5">
                <p className="text-sm font-medium text-amber-400">
                  Edição Especial em Família
                </p>
                <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-slate-50 leading-[1.08] [text-wrap:balance]">
                  Melhores do Ano da Família
                </h1>
                <p className="text-base sm:text-lg text-slate-300 max-w-xl leading-relaxed">
                  Deixe esta tela na TV da sala. Peça para todos escanearem o QR Code no celular e inicie a primeira categoria quando a família estiver pronta.
                </p>

                {participants.length < 2 ? (
                  <div className="rounded-2xl bg-slate-900/90 border border-amber-400/30 p-5">
                    <p className="text-sm text-amber-200 font-medium">
                      Cadastre pelo menos 2 participantes para liberar a votação.
                    </p>
                    <div className="mt-4 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={onOpenParticipants}
                        className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-400 text-slate-950 text-sm font-semibold hover:bg-amber-300 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                      >
                        <Users className="h-4 w-4" />
                        <span>Cadastrar Participantes</span>
                      </button>
                      <button
                        type="button"
                        onClick={onOpenQr}
                        className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-800 text-slate-100 text-sm font-medium hover:bg-slate-700 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                      >
                        <QrCode className="h-4 w-4 text-amber-400" />
                        <span>Mostrar QR Code</span>
                      </button>
                    </div>
                  </div>
                ) : categories.length === 0 ? (
                  <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 text-sm text-slate-300">
                    Nenhuma categoria encontrada. Crie ou restaure as categorias na aba Categorias.
                  </div>
                ) : (
                  <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 sm:p-6 space-y-4">
                    <div>
                      <label
                        htmlFor="lobby-category-select"
                        className="block text-xs font-medium text-slate-400 mb-2"
                      >
                        {allCompleted
                          ? 'Todas as categorias já tiveram vencedor — escolha uma para repetir:'
                          : 'Próxima categoria a apresentar:'}
                      </label>
                      <select
                        id="lobby-category-select"
                        value={selectedLobbyCategoryId}
                        onChange={(e) => setSelectedLobbyCategoryId(e.target.value)}
                        className="w-full min-h-[48px] rounded-xl bg-slate-950 border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-100 focus:border-amber-400 focus:outline-none"
                      >
                        {categories.map((cat, idx) => (
                          <option key={cat.id} value={cat.id}>
                            {String(idx + 1).padStart(2, '0')}. {cat.title}
                            {cat.winner_id ? ' (Concluída)' : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          selectedLobbyCategoryId && onStartCategory(selectedLobbyCategoryId)
                        }
                        className="min-h-[48px] px-6 py-3 rounded-xl bg-amber-400 text-slate-950 text-base font-semibold hover:bg-amber-300 active:scale-[0.98] transition-all inline-flex items-center gap-2.5 shadow-lg shadow-amber-500/15 whitespace-nowrap"
                      >
                        <Play className="h-5 w-5 fill-current" />
                        <span>Abrir Votação</span>
                      </button>

                      <button
                        type="button"
                        onClick={onOpenQr}
                        className="min-h-[48px] px-5 py-3 rounded-xl bg-slate-800 text-slate-100 text-sm font-medium hover:bg-slate-700 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                      >
                        <QrCode className="h-4 w-4 text-amber-400" />
                        <span>QR Code dos Celulares</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Golden Trophy Showcase */}
              <div className="lg:col-span-5 flex justify-center">
                <div className="relative w-64 h-64 sm:w-80 sm:h-80 rounded-3xl overflow-hidden border border-amber-400/25 bg-slate-900 shadow-2xl">
                  {!trophyFailed ? (
                    <img
                      src={TROPHY_STATUE_SRC}
                      alt="Troféu dourado Melhores do Ano da Família"
                      referrerPolicy="no-referrer"
                      onError={() => setTrophyFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="h-full w-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 to-slate-950 text-amber-400">
                      <Trophy className="h-20 w-20" />
                    </div>
                  )}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />
                </div>
              </div>
            </div>

            {/* Hall of Winners if any category already finished */}
            {wonCount > 0 && (
              <div className="mt-14 border-t border-slate-800/80 pt-8">
                <h2 className="font-display text-2xl font-bold text-slate-100">
                  Premiados da Noite
                </h2>
                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {categories
                    .filter((c) => Boolean(c.winner_id))
                    .map((cat) => {
                      const champ = cat.winner_id ? participantMap.get(cat.winner_id) : null;
                      if (!champ) return null;
                      return (
                        <div
                          key={cat.id}
                          className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 flex items-center gap-3.5"
                        >
                          <ParticipantAvatar
                            name={champ.name}
                            avatarUrl={champ.avatar_url}
                            size="md"
                            goldFrame
                          />
                          <div className="min-w-0">
                            <p className="text-xs text-amber-400 font-medium truncate">
                              {cat.title}
                            </p>
                            <p className="font-display text-lg font-bold text-slate-100 truncate">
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
          </div>
        )}

        {/* ================= VOTING STATE ================= */}
        {eventState.status === 'voting' && activeCategory && (
          <div className="mx-auto max-w-3xl text-center py-6 sm:py-10">
            <p className="text-sm font-medium text-amber-400">Votação Aberta nos Celulares</p>
            <h1 className="mt-3 font-display text-4xl sm:text-5xl lg:text-6xl font-bold text-slate-50 leading-tight [text-wrap:balance]">
              {activeCategory.title}
            </h1>
            {activeCategory.description && (
              <p className="mt-3 text-lg sm:text-xl text-slate-300 max-w-2xl mx-auto">
                {activeCategory.description}
              </p>
            )}

            {/* Live Vote Counter without revealing candidates */}
            <div className="mt-10 rounded-3xl bg-slate-900/90 border border-slate-800 p-7 sm:p-10 shadow-2xl">
              <div className="text-5xl sm:text-6xl font-bold font-mono-tabular text-amber-400">
                {currentRoundVotes.length}{' '}
                <span className="text-2xl sm:text-3xl font-normal text-slate-400">
                  de {participants.length}
                </span>
              </div>
              <p className="mt-2 text-base font-medium text-slate-200">
                {currentRoundVotes.length === 1 ? 'voto recebido' : 'votos recebidos'}
              </p>

              <div className="mt-6 h-3 w-full overflow-hidden rounded-full bg-slate-950 border border-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-300 transition-all duration-300"
                  style={{
                    width: `${
                      participants.length > 0
                        ? Math.min(100, Math.round((currentRoundVotes.length / participants.length) * 100))
                        : 0
                    }%`,
                  }}
                />
              </div>

              {votersWhoVotedNames.length > 0 && (
                <p className="mt-4 text-xs text-slate-400 leading-relaxed">
                  Já votaram: {votersWhoVotedNames.join(' · ')}
                </p>
              )}

              {stageNotice && (
                <p className="mt-4 text-sm text-rose-400" role="alert">
                  {stageNotice}
                </p>
              )}

              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleCloseVotingAndReveal}
                  className="min-h-[52px] px-7 py-3.5 rounded-xl bg-amber-400 text-slate-950 text-base font-semibold hover:bg-amber-300 active:scale-[0.98] transition-all inline-flex items-center gap-2.5 shadow-lg shadow-amber-500/20 whitespace-nowrap"
                >
                  <Trophy className="h-5 w-5" />
                  <span>Encerrar Votação e Revelar</span>
                </button>

                <button
                  type="button"
                  onClick={handleReturnToLobby}
                  className="min-h-[52px] px-5 py-3.5 rounded-xl bg-slate-800 text-slate-200 text-sm font-medium hover:bg-slate-700 transition-colors whitespace-nowrap"
                >
                  Voltar ao Lobby
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ================= TIE-BREAKER STATE ================= */}
        {eventState.status === 'tie_breaker' && activeCategory && (
          <div className="mx-auto max-w-4xl text-center py-4 sm:py-8">
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.25 }}
              className="inline-flex items-center gap-2.5 text-amber-400 mb-3"
            >
              <Scale className="h-6 w-6" />
              <span className="text-base font-semibold tracking-wide">
                {activeCategory.title}
              </span>
            </motion.div>

            <h1 className="font-display text-5xl sm:text-6xl font-bold text-amber-400 tracking-tight">
              DEU EMPATE!
            </h1>
            <p className="mt-3 text-base sm:text-lg text-slate-300 max-w-xl mx-auto">
              Estes finalistas empataram no primeiro lugar. Os celulares já estão liberados para o voto decisivo entre eles!
            </p>

            {/* Tied Finalists Side by Side */}
            <div className="mt-8 grid grid-cols-2 sm:flex sm:flex-wrap sm:justify-center gap-6">
              {tiedParticipants.map((candidate) => (
                <motion.div
                  key={candidate.id}
                  initial={{ y: 12, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  className="rounded-2xl bg-slate-900/95 border border-amber-400/40 p-6 flex flex-col items-center gap-4 min-w-[170px] sm:w-52 shadow-xl"
                >
                  <ParticipantAvatar
                    name={candidate.name}
                    avatarUrl={candidate.avatar_url}
                    size="xl"
                    goldFrame
                  />
                  <h2 className="font-display text-xl font-bold text-slate-50 text-center">
                    {candidate.name}
                  </h2>
                </motion.div>
              ))}
            </div>

            {/* Tie-breaker live control */}
            <div className="mt-9 rounded-2xl bg-slate-900/90 border border-slate-800 p-6 max-w-xl mx-auto">
              {!tieRoundActive ? (
                <div className="space-y-4">
                  <p className="text-sm text-slate-300">
                    Pronto para acompanhar os votos do desempate ao vivo na TV?
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setTieRoundActive(true)}
                      className="min-h-[48px] px-6 py-3 rounded-xl bg-amber-400 text-slate-950 text-base font-semibold hover:bg-amber-300 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                    >
                      <Play className="h-5 w-5 fill-current" />
                      <span>Iniciar Rodada de Desempate</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="text-4xl font-bold font-mono-tabular text-amber-400">
                    {currentRoundVotes.length}{' '}
                    <span className="text-xl font-normal text-slate-400">
                      de {participants.length} votos no desempate
                    </span>
                  </div>
                  {votersWhoVotedNames.length > 0 && (
                    <p className="text-xs text-slate-400">
                      Já votaram: {votersWhoVotedNames.join(' · ')}
                    </p>
                  )}
                  {stageNotice && (
                    <p className="text-sm text-rose-400" role="alert">
                      {stageNotice}
                    </p>
                  )}
                  <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={handleCloseVotingAndReveal}
                      className="min-h-[50px] px-6 py-3 rounded-xl bg-amber-400 text-slate-950 text-base font-semibold hover:bg-amber-300 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                    >
                      <Trophy className="h-5 w-5" />
                      <span>Encerrar Desempate e Revelar</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleReturnToLobby}
                      className="min-h-[50px] px-4 py-3 rounded-xl bg-slate-800 text-slate-300 text-sm font-medium hover:bg-slate-700 whitespace-nowrap"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= REVEALING COUNTDOWN STATE ================= */}
        {eventState.status === 'revealing' && activeCategory && (
          <div className="mx-auto max-w-2xl text-center py-14 sm:py-20">
            <p className="text-base font-medium text-amber-400">{activeCategory.title}</p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-semibold text-slate-200">
              E o troféu vai para...
            </h2>

            <motion.div
              key={countdown}
              initial={{ scale: 0.65, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.25 }}
              className="mt-8 font-display text-[8rem] sm:text-[10rem] leading-none font-bold text-amber-400 drop-shadow-[0_0_40px_rgba(251,191,36,0.35)] tabular-nums"
            >
              {countdown}
            </motion.div>
          </div>
        )}

        {/* ================= WINNER STATE (TOP 1 SPOTLIGHT) ================= */}
        {eventState.status === 'winner' && activeCategory && winnerParticipant && (
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="mx-auto max-w-3xl text-center py-4 sm:py-8"
          >
            <div className="inline-flex items-center gap-2 text-amber-400">
              <Crown className="h-5 w-5" />
              <span className="text-sm font-semibold">Campeão da Categoria</span>
            </div>

            <h1 className="mt-2 font-display text-3xl sm:text-5xl font-bold text-slate-100 [text-wrap:balance]">
              {activeCategory.title}
            </h1>
            {activeCategory.description && (
              <p className="mt-2 text-base text-slate-400">{activeCategory.description}</p>
            )}

            <div className="mt-8 rounded-3xl bg-slate-900/90 border border-amber-400/35 p-8 sm:p-10 shadow-2xl flex flex-col items-center">
              <div className="relative">
                <ParticipantAvatar
                  name={winnerParticipant.name}
                  avatarUrl={winnerParticipant.avatar_url}
                  size="hero"
                  goldFrame
                />
                <div className="absolute -bottom-3 -right-3 flex h-14 w-14 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow-xl ring-4 ring-slate-900">
                  <Trophy className="h-7 w-7" />
                </div>
              </div>

              <h2 className="mt-7 font-display text-4xl sm:text-5xl font-bold text-amber-300">
                {winnerParticipant.name}
              </h2>

              <p className="mt-3 text-base text-slate-300 tabular-nums">
                Venceu com{' '}
                <span className="font-semibold text-amber-400">
                  {activeCategory.winner_votes ?? 0}
                </span>{' '}
                {(activeCategory.winner_votes ?? 0) === 1 ? 'voto' : 'votos'}
              </p>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleNextCategory}
                  className="min-h-[48px] px-6 py-3 rounded-xl bg-amber-400 text-slate-950 text-base font-semibold hover:bg-amber-300 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <span>
                    {categories.some((c) => !c.winner_id && c.id !== activeCategory.id)
                      ? 'Próxima Categoria'
                      : 'Ver Resumo da Cerimônia'}
                  </span>
                  <ArrowRight className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  onClick={() => onStartCategory(activeCategory.id)}
                  className="min-h-[48px] px-5 py-3 rounded-xl bg-slate-800 text-slate-200 text-sm font-medium hover:bg-slate-700 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Votar Novamente</span>
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
