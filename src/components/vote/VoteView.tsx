import {
  Award,
  Camera,
  Check,
  Crown,
  Lock,
  Scale,
  Sparkles,
  Ticket,
  Trophy,
  Tv,
  Upload,
} from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useCeremonyData } from '../../hooks/useCeremonyData';
import { uploadParticipantAvatar } from '../../lib/avatarUpload';
import { computeStandings } from '../../lib/standings';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { AnimatedPremiereBackdrop } from '../AnimatedPremiereBackdrop';
import { ParticipantAvatar } from '../ParticipantAvatar';
import { SupabaseSetupNotice } from '../SupabaseSetupNotice';

const VOTER_STORAGE_KEY = 'melhores_ano_voter_id';
const VOTED_ROUNDS_STORAGE_KEY = 'melhores_ano_voted_rounds';

function getLocalVotedMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(VOTED_ROUNDS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveLocalVotedChoice(roundKey: string, candidateId: string): void {
  try {
    const current = getLocalVotedMap();
    current[roundKey] = candidateId;
    localStorage.setItem(VOTED_ROUNDS_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // ignore storage limits
  }
}

export function VoteView() {
  const {
    participants,
    categories,
    eventState,
    votes,
    loading,
    schemaMissing,
    error,
    refreshAll,
  } = useCeremonyData({ seedDefaultsIfEmpty: false });

  const [voterId, setVoterId] = useState<string>(() => {
    try {
      return localStorage.getItem(VOTER_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  // Registration state (Name + Photo only)
  const [regName, setRegName] = useState('');
  const [regPhotoFile, setRegPhotoFile] = useState<File | null>(null);
  const [regPreviewUrl, setRegPreviewUrl] = useState<string | null>(null);
  const [registering, setRegistering] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [showExistingPicker, setShowExistingPicker] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  // Voting state
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [localVotedMap, setLocalVotedMap] = useState<Record<string, string>>(getLocalVotedMap);
  const lastVibratedRoundRef = useRef<string>('');

  const currentVoter = useMemo(
    () => participants.find((p) => p.id === voterId) || null,
    [participants, voterId]
  );

  useEffect(() => {
    if (!loading && voterId && !currentVoter) {
      setVoterId('');
      setSelectedCandidateId('');
      setLocalVotedMap({});
      try {
        localStorage.removeItem(VOTER_STORAGE_KEY);
        localStorage.removeItem(VOTED_ROUNDS_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
  }, [loading, voterId, currentVoter]);

  useEffect(() => {
    return () => {
      if (regPreviewUrl) {
        URL.revokeObjectURL(regPreviewUrl);
      }
    };
  }, [regPreviewUrl]);

  // Reset selected candidate and trigger subtle haptic vibration when voting or tie-breaker opens
  useEffect(() => {
    setSelectedCandidateId('');
    setSubmitError(null);

    if (
      currentVoter &&
      eventState &&
      (eventState.status === 'voting' || eventState.status === 'tie_breaker') &&
      eventState.active_category_id
    ) {
      const vibKey = `${eventState.status}_${eventState.active_category_id}_${eventState.round}`;
      if (lastVibratedRoundRef.current !== vibKey) {
        lastVibratedRoundRef.current = vibKey;
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try {
            navigator.vibrate(50);
          } catch {
            // ignore unsupported devices
          }
        }
      }
    }
  }, [currentVoter, eventState]);

  const activeCategory = useMemo(
    () => categories.find((c) => c.id === eventState?.active_category_id) || null,
    [categories, eventState?.active_category_id]
  );

  const eligibleCandidates = useMemo(() => {
    if (!eventState) return [];
    if (eventState.status === 'tie_breaker' && eventState.tied_candidates.length > 0) {
      const tiedSet = new Set(eventState.tied_candidates);
      return participants.filter((p) => tiedSet.has(p.id));
    }
    return participants;
  }, [participants, eventState]);

  const roundKey =
    eventState?.active_category_id && currentVoter
      ? `${eventState.active_category_id}_${eventState.round || 1}_${currentVoter.id}`
      : '';

  const serverVote = useMemo(() => {
    if (!eventState?.active_category_id || !currentVoter) return null;
    return (
      votes.find(
        (v) =>
          v.category_id === eventState.active_category_id &&
          v.round === (eventState.round || 1) &&
          v.voter_id === currentVoter.id
      ) || null
    );
  }, [votes, eventState?.active_category_id, eventState?.round, currentVoter]);

  const hasAlreadyVoted = Boolean(serverVote || (roundKey && localVotedMap[roundKey]));
  const votedCandidateId = serverVote?.candidate_id || (roundKey ? localVotedMap[roundKey] : '');
  const votedCandidate = useMemo(
    () => participants.find((p) => p.id === votedCandidateId) || null,
    [participants, votedCandidateId]
  );

  const selectedCandidate = useMemo(
    () => eligibleCandidates.find((c) => c.id === selectedCandidateId) || null,
    [eligibleCandidates, selectedCandidateId]
  );

  const winnerParticipant = useMemo(() => {
    if (!activeCategory?.winner_id) return null;
    return participants.find((p) => p.id === activeCategory.winner_id) || null;
  }, [activeCategory, participants]);

  const allCompleted = useMemo(
    () => categories.length > 0 && categories.every((c) => Boolean(c.winner_id)),
    [categories]
  );

  const top3Standings = useMemo(
    () => (allCompleted ? computeStandings(participants, categories, votes).slice(0, 3) : []),
    [allCompleted, participants, categories, votes]
  );

  if (!isSupabaseConfigured || schemaMissing) {
    return (
      <SupabaseSetupNotice
        schemaMissing={schemaMissing}
        errorMessage={error}
        onRetry={refreshAll}
      />
    );
  }

  const handleSelectPhoto = (file: File) => {
    if (regPreviewUrl) URL.revokeObjectURL(regPreviewUrl);
    setRegPhotoFile(file);
    setRegPreviewUrl(URL.createObjectURL(file));
    setRegError(null);
  };

  const handleRegisterParticipant = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;

    const trimmedName = regName.trim();
    if (!trimmedName) {
      setRegError('Digite o seu nome para emitir sua credencial.');
      return;
    }

    setRegistering(true);
    setRegError(null);

    try {
      let avatarUrl: string | null = null;
      if (regPhotoFile) {
        avatarUrl = await uploadParticipantAvatar(regPhotoFile);
      }

      const { data: created, error: insertError } = await supabase
        .from('participants')
        .insert({
          name: trimmedName,
          avatar_url: avatarUrl,
        })
        .select('*')
        .single();

      if (insertError) {
        setRegError(insertError.message);
        setRegistering(false);
        return;
      }

      if (created?.id) {
        setVoterId(created.id);
        try {
          localStorage.setItem(VOTER_STORAGE_KEY, created.id);
        } catch {
          // ignore
        }
        setRegName('');
        setRegPhotoFile(null);
        if (regPreviewUrl) {
          URL.revokeObjectURL(regPreviewUrl);
          setRegPreviewUrl(null);
        }
        await refreshAll();
      }
    } catch (err) {
      setRegError(err instanceof Error ? err.message : 'Erro ao concluir seu cadastro.');
    } finally {
      setRegistering(false);
    }
  };

  const handleSelectExistingVoter = (id: string) => {
    setVoterId(id);
    setShowExistingPicker(false);
    try {
      localStorage.setItem(VOTER_STORAGE_KEY, id);
    } catch {
      // ignore
    }
  };

  const handleSwitchVoter = () => {
    setVoterId('');
    setSelectedCandidateId('');
    setShowExistingPicker(false);
    try {
      localStorage.removeItem(VOTER_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const handleSubmitVote = async () => {
    if (!supabase || !currentVoter || !eventState?.active_category_id || !selectedCandidateId) {
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    const currentRound = eventState.round || 1;
    const key = `${eventState.active_category_id}_${currentRound}_${currentVoter.id}`;

    const { error: insertError } = await supabase.from('votes').insert({
      category_id: eventState.active_category_id,
      voter_id: currentVoter.id,
      candidate_id: selectedCandidateId,
      round: currentRound,
    });

    if (insertError) {
      if (insertError.code === '23505') {
        saveLocalVotedChoice(key, selectedCandidateId);
        setLocalVotedMap(getLocalVotedMap());
        await refreshAll();
      } else {
        setSubmitError(insertError.message);
      }
    } else {
      saveLocalVotedChoice(key, selectedCandidateId);
      setLocalVotedMap(getLocalVotedMap());
      await refreshAll();
    }

    setSubmitting(false);
  };

  const isTieBackdrop = eventState?.status === 'tie_breaker';
  const isPodiumMobile = eventState?.status === 'lobby' && allCompleted && participants.length > 0;
  const isCenterSpotlight =
    isPodiumMobile || eventState?.status === 'revealing' || eventState?.status === 'winner';

  return (
    <div
      className={`relative min-h-screen text-slate-100 flex flex-col ${
        isTieBackdrop ? 'gala-backdrop-tie' : 'gala-backdrop'
      }`}
    >
      <AnimatedPremiereBackdrop
        variant={isTieBackdrop ? 'tie' : isCenterSpotlight ? 'spotlight' : 'default'}
        highDust={isPodiumMobile || eventState?.status === 'winner'}
      />

      {/* Isolated Mobile Header — Credencial VIP */}
      <header className="sticky top-0 z-30 h-[54px] border-b border-[#D4AF37]/20 bg-[#070709]/85 backdrop-blur-xl px-4 flex items-center justify-between gap-4">
        <span className="font-display text-sm sm:text-base font-bold tracking-wider text-liquid-gold whitespace-nowrap shrink-0">
          Melhores do Ano
        </span>

        {currentVoter ? (
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs text-[#F3E5AB] truncate max-w-[130px]">
              {currentVoter.name}
            </span>
            <button
              type="button"
              onClick={handleSwitchVoter}
              className="min-h-[36px] px-2.5 rounded-lg bg-[#121218] border border-[#D4AF37]/30 text-xs font-medium text-[#F3E5AB] hover:border-[#D4AF37] whitespace-nowrap shrink-0"
            >
              Trocar
            </button>
          </div>
        ) : (
          <span className="text-[11px] uppercase tracking-[0.16em] text-[#D4AF37] whitespace-nowrap shrink-0">
            Credencial VIP
          </span>
        )}
      </header>

      <main className="relative z-10 flex-1 mx-auto w-full max-w-2xl px-4 py-6 pb-28 sm:px-6">
        {loading || !eventState ? (
          <div className="flex min-h-[60vh] items-center justify-center text-sm tracking-widest text-[#F3E5AB]/70">
            Preparando sua credencial...
          </div>
        ) : !currentVoter ? (
          /* ================= ATO I (CELULAR): CREDENCIAL VIP — CADASTRO NOME + FOTO ================= */
          <div className="mx-auto max-w-md pt-2">
            <div className="text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#D4AF37]/15 text-[#F3E5AB] ring-1 ring-[#D4AF37]/40">
                <Ticket className="h-5 w-5" />
              </div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
                Credencial VIP
              </p>
              <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-liquid-gold">
                Tapete Vermelho
              </h1>
              <p className="mt-1.5 text-sm text-slate-300 tracking-wide">
                Informe seu nome e coloque uma foto engraçada ou divertida para receber sua credencial na plateia!
              </p>
            </div>

            {!showExistingPicker ? (
              <form
                onSubmit={handleRegisterParticipant}
                className="gala-card-gold mt-6 rounded-3xl p-6 space-y-5"
              >
                {/* Photo Upload Circle */}
                <div className="flex flex-col items-center gap-3">
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleSelectPhoto(file);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    aria-label="Escolher ou tirar foto"
                    className="group relative rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FBBF24]"
                  >
                    {regPreviewUrl ? (
                      <ParticipantAvatar
                        name={regName || 'VIP'}
                        avatarUrl={regPreviewUrl}
                        size="xl"
                        goldFrame
                      />
                    ) : (
                      <div className="h-28 w-28 rounded-full border-2 border-dashed border-[#D4AF37]/50 bg-[#070709]/80 flex flex-col items-center justify-center gap-1.5 text-[#F3E5AB]/80 group-hover:border-[#FBBF24] transition-colors px-2 text-center">
                        <Camera className="h-7 w-7 text-[#D4AF37]" />
                        <span className="text-[11px] font-medium tracking-wide leading-tight">
                          Foto Divertida
                        </span>
                      </div>
                    )}
                    <span className="btn-liquid-gold absolute -bottom-1 -right-1 flex h-9 w-9 items-center justify-center rounded-full ring-2 ring-[#070709]">
                      <Upload className="h-4 w-4" />
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="text-xs font-medium text-[#F3E5AB] hover:text-[#FBBF24] py-1 tracking-wide text-center"
                  >
                    {regPreviewUrl
                      ? 'Trocar por outra foto divertida'
                      : 'Tirar selfie ou escolher uma foto engraçada / divertida'}
                  </button>
                </div>

                {/* Name Input Only */}
                <div>
                  <label
                    htmlFor="mobile-participant-name"
                    className="block text-xs font-medium uppercase tracking-[0.14em] text-[#F3E5AB]/85 mb-2"
                  >
                    Seu nome
                  </label>
                  <input
                    id="mobile-participant-name"
                    type="text"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Ex: Primo Lucas"
                    autoComplete="name"
                    className="w-full min-h-[48px] rounded-xl bg-[#070709]/90 border border-[#D4AF37]/30 px-4 py-3 text-base text-slate-100 placeholder:text-slate-500 focus:border-[#FBBF24] focus:outline-none"
                  />
                </div>

                {regError && (
                  <p className="text-sm text-rose-300 text-center" role="alert">
                    {regError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={registering}
                  className="btn-liquid-gold shimmer-gold w-full min-h-[50px] rounded-xl text-base font-bold active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Check className="h-5 w-5" />
                  <span>{registering ? 'Emitindo Credencial...' : 'Entrar na Plateia'}</span>
                </button>
              </form>
            ) : (
              /* Existing Participants Picker */
              <div className="mt-6 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  {participants.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectExistingVoter(p.id)}
                      className="gala-card group min-h-[172px] rounded-3xl p-5 flex flex-col items-center justify-center gap-3.5 text-center hover:border-[#D4AF37] active:scale-[0.98] transition-all"
                    >
                      <ParticipantAvatar name={p.name} avatarUrl={p.avatar_url} size="xl" goldFrame />
                      <span className="font-display font-bold text-base text-[#F3E5AB] line-clamp-2">
                        {p.name}
                      </span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowExistingPicker(false)}
                  className="gala-card w-full min-h-[44px] rounded-xl text-xs font-medium text-slate-300 hover:text-[#F3E5AB]"
                >
                  Voltar para novo cadastro
                </button>
              </div>
            )}

            {participants.length > 0 && !showExistingPicker && (
              <div className="mt-5 text-center">
                <button
                  type="button"
                  onClick={() => setShowExistingPicker(true)}
                  className="min-h-[44px] px-4 py-2 text-xs font-medium tracking-wide text-slate-300 hover:text-[#F3E5AB] transition-colors"
                >
                  Já tenho credencial — escolher meu nome ({participants.length})
                </button>
              </div>
            )}
          </div>
        ) : eventState.status === 'lobby' && allCompleted ? (
          /* ================= PÓDIO FINAL NO CELULAR ================= */
          <div className="mx-auto max-w-md pt-4 text-center space-y-5">
            <div className="gala-card-gold rounded-3xl p-6 sm:p-7 flex flex-col items-center">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
                <Trophy className="h-4 w-4" />
                <span>Premiação Encerrada</span>
              </div>
              <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-liquid-gold">
                Pódio Final
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-300">
                Confira o pódio completo e o desfile dos participantes na TV!
              </p>

              <div className="mt-6 w-full space-y-3 text-left">
                {top3Standings.map((entry) => (
                  <div
                    key={entry.participant.id}
                    className={`rounded-2xl p-3.5 flex items-center gap-3.5 ${
                      entry.rank === 1
                        ? 'gala-card-gold border-[#D4AF37]/60'
                        : 'bg-[#070709]/80 border border-[#D4AF37]/25'
                    }`}
                  >
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-display text-sm font-bold ${
                        entry.rank === 1
                          ? 'btn-liquid-gold'
                          : entry.rank === 2
                          ? 'bg-slate-300/20 text-slate-200 border border-slate-300/40'
                          : 'bg-amber-700/25 text-amber-400 border border-amber-600/40'
                      }`}
                    >
                      {entry.rank}º
                    </div>
                    <ParticipantAvatar
                      name={entry.participant.name}
                      avatarUrl={entry.participant.avatar_url}
                      size="md"
                      goldFrame={entry.rank === 1}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-display font-bold text-sm text-[#F3E5AB] truncate">
                        {entry.participant.name}
                      </p>
                      <p className="text-xs text-slate-400 tabular-nums">
                        {entry.trophies} {entry.trophies === 1 ? 'troféu' : 'troféus'} ·{' '}
                        {entry.totalVotes} {entry.totalVotes === 1 ? 'voto' : 'votos'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : eventState.status === 'lobby' ? (
          /* ================= ATO I (CELULAR): CREDENCIAL VIP NA PLATEIA ================= */
          <div className="mx-auto max-w-md pt-6 text-center">
            <div className="gala-card-gold rounded-3xl p-8 flex flex-col items-center">
              <span className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#D4AF37]">
                Credencial VIP Confirmada
              </span>

              <div className="shimmer-gold mt-5 rounded-full p-1 bg-gradient-to-br from-[#F3E5AB] via-[#D4AF37] to-[#FBBF24] shadow-[0_0_32px_rgba(212,175,55,0.35)]">
                <ParticipantAvatar
                  name={currentVoter.name}
                  avatarUrl={currentVoter.avatar_url}
                  size="xl"
                  className="ring-2 ring-[#070709]"
                />
              </div>

              <h1 className="mt-5 font-display text-2xl sm:text-3xl font-bold text-liquid-gold">
                {currentVoter.name}
              </h1>

              <p className="mt-3 text-sm sm:text-base text-slate-200 leading-relaxed tracking-wide">
                Seu lugar na plateia está reservado. Aguarde o início da cerimônia.
              </p>

              <div className="mt-6 pt-5 border-t border-[#D4AF37]/20 w-full flex items-center justify-center gap-2 text-xs font-medium tracking-[0.14em] uppercase text-[#D4AF37]">
                <Sparkles className="h-4 w-4" />
                <span>Melhores do Ano</span>
              </div>
            </div>
          </div>
        ) : (eventState.status === 'voting' || eventState.status === 'tie_breaker') &&
          activeCategory ? (
          hasAlreadyVoted ? (
            /* ================= ATO II (CELULAR): SELO LACRADO DOURADO ================= */
            <div className="mx-auto max-w-md pt-6 text-center">
              <div className="gala-card-gold rounded-3xl p-8 flex flex-col items-center">
                <div className="shimmer-gold flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-[#F3E5AB] via-[#D4AF37] to-[#B6891B] text-[#070709] shadow-[0_0_36px_rgba(212,175,55,0.42)] ring-4 ring-[#D4AF37]/30">
                  <Lock className="h-8 w-8 stroke-[2.2]" />
                </div>

                <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
                  Selo Oficial da Urna
                </p>

                <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-liquid-gold">
                  Voto Secreto Registrado
                </h1>

                {votedCandidate && (
                  <div className="mt-6 w-full rounded-2xl bg-[#070709]/80 border border-[#D4AF37]/30 p-4 flex items-center gap-3.5 text-left">
                    <ParticipantAvatar
                      name={votedCandidate.name}
                      avatarUrl={votedCandidate.avatar_url}
                      size="md"
                      goldFrame
                    />
                    <div className="min-w-0">
                      <p className="text-xs text-[#D4AF37] truncate">{activeCategory.title}</p>
                      <p className="font-display font-bold text-sm text-[#F3E5AB] truncate">
                        {votedCandidate.name}
                      </p>
                    </div>
                  </div>
                )}

                <p className="mt-5 text-xs tracking-wide text-slate-300">
                  Olhe para a TV e aguarde a apuração dos votos.
                </p>
              </div>
            </div>
          ) : (
            /* ================= ATO II / III (CELULAR): CÉDULA OFICIAL DE VOTAÇÃO ================= */
            <div>
              <div className="text-center max-w-xl mx-auto">
                <div className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
                  {eventState.status === 'tie_breaker' ? (
                    <>
                      <Scale className="h-3.5 w-3.5 text-[#FBBF24]" />
                      <span>Cédula de Desempate</span>
                    </>
                  ) : (
                    <>
                      <Award className="h-3.5 w-3.5" />
                      <span>Cédula Oficial de Votação</span>
                    </>
                  )}
                </div>

                <h1 className="font-display text-2xl sm:text-3xl font-bold text-liquid-gold [text-wrap:balance]">
                  {activeCategory.title}
                </h1>
                {activeCategory.description && (
                  <p className="mt-1.5 text-sm text-slate-300 tracking-wide">
                    {activeCategory.description}
                  </p>
                )}
                <p className="mt-3 text-xs font-medium tracking-wider text-[#F3E5AB]/85">
                  {eventState.status === 'tie_breaker'
                    ? 'Escolha entre os finalistas empatados:'
                    : 'Toque no retrato do seu indicado:'}
                </p>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
                {eligibleCandidates.map((candidate) => {
                  const isSelected = selectedCandidateId === candidate.id;
                  return (
                    <button
                      key={candidate.id}
                      type="button"
                      onClick={() => setSelectedCandidateId(candidate.id)}
                      aria-pressed={isSelected}
                      className={`relative min-h-[192px] rounded-3xl p-5 flex flex-col items-center justify-center gap-3.5 text-center transition-all active:scale-[0.98] ${
                        isSelected
                          ? 'gala-card-gold ring-2 ring-[#FBBF24] shadow-[0_0_34px_rgba(212,175,55,0.38)]'
                          : 'gala-card hover:border-[#D4AF37]/60'
                      }`}
                    >
                      {isSelected && (
                        <span className="btn-liquid-gold absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
                          <Check className="h-3 w-3 stroke-[3]" />
                          <span>Selecionado</span>
                        </span>
                      )}

                      <div
                        className={`rounded-full transition-all ${
                          isSelected
                            ? 'p-1 bg-gradient-to-br from-[#F3E5AB] via-[#D4AF37] to-[#FBBF24] shadow-[0_0_26px_rgba(251,191,36,0.45)]'
                            : ''
                        }`}
                      >
                        <ParticipantAvatar
                          name={candidate.name}
                          avatarUrl={candidate.avatar_url}
                          size="xl"
                          goldFrame={isSelected}
                        />
                      </div>

                      <span
                        className={`font-display font-bold text-base line-clamp-2 ${
                          isSelected ? 'text-[#F3E5AB]' : 'text-slate-100'
                        }`}
                      >
                        {candidate.name}
                      </span>
                    </button>
                  );
                })}
              </div>

              {submitError && (
                <p className="mt-4 text-center text-sm text-rose-300" role="alert">
                  {submitError}
                </p>
              )}
            </div>
          )
        ) : eventState.status === 'revealing' ? (
          /* ================= ATO III (CELULAR): SUSPENSE ================= */
          <div className="mx-auto max-w-md pt-10 text-center">
            <div className="gala-card-gold rounded-3xl p-8 flex flex-col items-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#D4AF37]/15 text-[#F3E5AB] ring-1 ring-[#D4AF37]/40">
                <Tv className="h-8 w-8" />
              </div>
              <h1 className="mt-5 font-display text-2xl sm:text-3xl font-bold text-liquid-gold">
                Olhe para a TV!
              </h1>
              <p className="mt-2 text-sm text-slate-300 tracking-wide">
                Contagem regressiva no telão para revelar o vencedor de{' '}
                <span className="font-semibold text-[#F3E5AB]">
                  {activeCategory?.title}
                </span>
                .
              </p>
            </div>
          </div>
        ) : eventState.status === 'winner' && activeCategory ? (
          /* ================= ATO III (CELULAR): GRANDE CAMPEÃO ================= */
          <div className="mx-auto max-w-md pt-6 text-center">
            <div className="gala-card-gold rounded-3xl p-8 flex flex-col items-center">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37] mb-2">
                <Crown className="h-4 w-4" />
                <span>Campeão Consagrado</span>
              </div>
              <h1 className="font-display text-2xl font-bold text-[#F3E5AB]">
                {activeCategory.title}
              </h1>

              {winnerParticipant && (
                <>
                  <div className="shimmer-gold mt-6 rounded-full p-1 bg-gradient-to-br from-[#F3E5AB] via-[#D4AF37] to-[#FBBF24] shadow-[0_0_32px_rgba(212,175,55,0.4)]">
                    <ParticipantAvatar
                      name={winnerParticipant.name}
                      avatarUrl={winnerParticipant.avatar_url}
                      size="xl"
                      className="ring-2 ring-[#070709]"
                    />
                  </div>
                  <h2 className="mt-5 font-display text-3xl font-bold text-liquid-gold">
                    {winnerParticipant.name}
                  </h2>
                  {typeof activeCategory.winner_votes === 'number' && (
                    <p className="mt-1.5 text-sm text-slate-300 tabular-nums">
                      {activeCategory.winner_votes}{' '}
                      {activeCategory.winner_votes === 1 ? 'voto' : 'votos'}
                    </p>
                  )}
                </>
              )}

              <p className="mt-6 text-xs tracking-wide text-slate-400">
                Aguarde a próxima categoria na cerimônia.
              </p>
            </div>
          </div>
        ) : null}
      </main>

      {/* Thumb-Zone Sticky Confirm CTA Bar */}
      {currentVoter &&
        (eventState?.status === 'voting' || eventState?.status === 'tie_breaker') &&
        !hasAlreadyVoted &&
        selectedCandidate && (
          <div className="fixed bottom-0 left-0 right-0 z-30 bg-gradient-to-t from-[#070709] via-[#070709]/95 to-transparent px-4 pb-4 pt-6">
            <div className="mx-auto max-w-lg">
              <button
                type="button"
                onClick={handleSubmitVote}
                disabled={submitting}
                className="btn-liquid-gold shimmer-gold w-full h-12 rounded-xl font-bold text-sm sm:text-base flex items-center justify-center gap-2 active:scale-[0.98] transition-all disabled:opacity-60"
              >
                <Lock className="h-4 w-4" />
                <span>
                  {submitting
                    ? 'Depositando voto...'
                    : `Depositar Voto na Urna (${selectedCandidate.name})`}
                </span>
              </button>
            </div>
          </div>
        )}
    </div>
  );
}
