import {
  Camera,
  Check,
  CheckCircle2,
  Crown,
  Scale,
  Trophy,
  Tv,
  Upload,
  UserPlus,
} from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useCeremonyData } from '../../hooks/useCeremonyData';
import { uploadParticipantAvatar } from '../../lib/avatarUpload';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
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

  const currentVoter = useMemo(
    () => participants.find((p) => p.id === voterId) || null,
    [participants, voterId]
  );

  // Clear stale voterId if participant was removed by host
  useEffect(() => {
    if (!loading && voterId && participants.length > 0 && !currentVoter) {
      setVoterId('');
      try {
        localStorage.removeItem(VOTER_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
  }, [loading, voterId, participants, currentVoter]);

  // Cleanup object URL preview
  useEffect(() => {
    return () => {
      if (regPreviewUrl) {
        URL.revokeObjectURL(regPreviewUrl);
      }
    };
  }, [regPreviewUrl]);

  // Reset selected candidate whenever category, status, or round changes
  useEffect(() => {
    setSelectedCandidateId('');
    setSubmitError(null);
  }, [eventState?.active_category_id, eventState?.status, eventState?.round]);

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
      setRegError('Digite o seu nome para participar.');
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

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Isolated Mobile Header — no links to Host/TV */}
      <header className="sticky top-0 z-30 h-[54px] border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md px-4 flex items-center justify-between gap-4">
        <span className="font-display text-base font-bold text-amber-400 whitespace-nowrap shrink-0">
          Melhores do Ano
        </span>

        {currentVoter ? (
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs text-slate-300 truncate max-w-[140px]">
              {currentVoter.name}
            </span>
            <button
              type="button"
              onClick={handleSwitchVoter}
              className="min-h-[36px] px-2.5 rounded-lg bg-slate-900 border border-slate-800 text-xs font-medium text-amber-300 hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              Trocar
            </button>
          </div>
        ) : (
          <span className="text-xs text-slate-400 whitespace-nowrap shrink-0">Participante</span>
        )}
      </header>

      <main className="flex-1 mx-auto w-full max-w-2xl px-4 py-6 pb-28 sm:px-6">
        {loading || !eventState ? (
          <div className="flex min-h-[60vh] items-center justify-center text-sm text-slate-400">
            Carregando premiação...
          </div>
        ) : !currentVoter ? (
          /* ================= STEP 1: MOBILE REGISTRATION (NAME + PHOTO ONLY) ================= */
          <div className="mx-auto max-w-md pt-2">
            <div className="text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-amber-400/10 text-amber-400">
                <UserPlus className="h-5 w-5" />
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-50">
                Entre na Premiação
              </h1>
              <p className="mt-1.5 text-sm text-slate-400">
                Coloque seu nome e uma foto para participar e aguardar a votação.
              </p>
            </div>

            {!showExistingPicker ? (
              <form
                onSubmit={handleRegisterParticipant}
                className="mt-6 rounded-3xl bg-slate-900 border border-slate-800 p-6 space-y-5"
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
                    className="group relative rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  >
                    {regPreviewUrl ? (
                      <ParticipantAvatar
                        name={regName || 'Você'}
                        avatarUrl={regPreviewUrl}
                        size="xl"
                        goldFrame
                      />
                    ) : (
                      <div className="h-28 w-28 rounded-full border-2 border-dashed border-slate-700 bg-slate-950 flex flex-col items-center justify-center gap-1.5 text-slate-400 group-hover:border-amber-400/70 group-hover:text-amber-300 transition-colors">
                        <Camera className="h-7 w-7" />
                        <span className="text-[11px] font-medium">Sua Foto</span>
                      </div>
                    )}
                    <span className="absolute -bottom-1 -right-1 flex h-9 w-9 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow-lg ring-2 ring-slate-900">
                      <Upload className="h-4 w-4" />
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="text-xs font-medium text-amber-300 hover:text-amber-200 py-1"
                  >
                    {regPreviewUrl ? 'Trocar foto' : 'Tirar selfie ou escolher da galeria'}
                  </button>
                </div>

                {/* Name Input Only */}
                <div>
                  <label
                    htmlFor="mobile-participant-name"
                    className="block text-xs font-medium text-slate-300 mb-2"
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
                    className="w-full min-h-[48px] rounded-xl bg-slate-950 border border-slate-800 px-4 py-3 text-base text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                {regError && (
                  <p className="text-sm text-rose-400 text-center" role="alert">
                    {regError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={registering}
                  className="w-full min-h-[50px] rounded-xl bg-amber-400 text-slate-950 text-base font-semibold hover:bg-amber-300 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <Check className="h-5 w-5" />
                  <span>{registering ? 'Cadastrando...' : 'Cadastrar e Aguardar'}</span>
                </button>
              </form>
            ) : (
              /* Existing Participants Picker (if already registered earlier) */
              <div className="mt-6 space-y-4">
                <div className="grid grid-cols-2 gap-3.5">
                  {participants.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectExistingVoter(p.id)}
                      className="group min-h-[128px] rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-col items-center justify-center gap-3 text-center hover:border-amber-400/60 active:scale-[0.98] transition-all"
                    >
                      <ParticipantAvatar name={p.name} avatarUrl={p.avatar_url} size="lg" />
                      <span className="font-semibold text-sm text-slate-100 group-hover:text-amber-300 line-clamp-2">
                        {p.name}
                      </span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowExistingPicker(false)}
                  className="w-full min-h-[44px] rounded-xl bg-slate-900 border border-slate-800 text-xs font-medium text-slate-300 hover:text-amber-300"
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
                  className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-400 hover:text-amber-300 transition-colors"
                >
                  Já fiz meu cadastro — escolher meu nome ({participants.length})
                </button>
              </div>
            )}
          </div>
        ) : eventState.status === 'lobby' ? (
          /* ================= LOBBY WAITING FOR NEXT CATEGORY ================= */
          <div className="mx-auto max-w-md pt-6 text-center">
            <div className="rounded-3xl bg-slate-900 border border-slate-800 p-8 flex flex-col items-center">
              <ParticipantAvatar
                name={currentVoter.name}
                avatarUrl={currentVoter.avatar_url}
                size="xl"
                goldFrame
              />
              <h1 className="mt-5 font-display text-2xl font-bold text-slate-50">
                Olá, {currentVoter.name}!
              </h1>
              <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                Você já está na premiação. Fique aguardando — assim que o apresentador iniciar a votação de uma nova categoria, ela aparecerá aqui automaticamente.
              </p>
              <div className="mt-6 inline-flex items-center gap-2 text-xs font-medium text-amber-400">
                <Trophy className="h-4 w-4" />
                <span>Aguardando nova categoria</span>
              </div>
            </div>
          </div>
        ) : (eventState.status === 'voting' || eventState.status === 'tie_breaker') &&
          activeCategory ? (
          hasAlreadyVoted ? (
            /* ================= VOTE REGISTERED ================= */
            <div className="mx-auto max-w-md pt-6 text-center">
              <div className="rounded-3xl bg-slate-900 border border-amber-400/35 p-8 flex flex-col items-center shadow-xl">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                  <CheckCircle2 className="h-9 w-9" />
                </div>
                <h1 className="mt-5 font-display text-2xl sm:text-3xl font-bold text-slate-50">
                  Voto registrado!
                </h1>
                <p className="mt-2 text-base font-medium text-amber-300">
                  Olhe para a TV
                </p>
                {votedCandidate && (
                  <div className="mt-6 w-full rounded-2xl bg-slate-950 border border-slate-800 p-4 flex items-center gap-3.5 text-left">
                    <ParticipantAvatar
                      name={votedCandidate.name}
                      avatarUrl={votedCandidate.avatar_url}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="text-xs text-slate-400">{activeCategory.title}</p>
                      <p className="font-semibold text-sm text-slate-100 truncate">
                        Seu voto: {votedCandidate.name}
                      </p>
                    </div>
                  </div>
                )}
                <p className="mt-5 text-xs text-slate-400">
                  Aguarde o encerramento da rodada para ver o resultado na TV.
                </p>
              </div>
            </div>
          ) : (
            /* ================= ACTIVE VOTING BALLOT ================= */
            <div>
              <div className="text-center max-w-xl mx-auto">
                {eventState.status === 'tie_breaker' && (
                  <div className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                    <Scale className="h-4 w-4" />
                    <span>Rodada de Desempate</span>
                  </div>
                )}
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-50 [text-wrap:balance]">
                  {activeCategory.title}
                </h1>
                {activeCategory.description && (
                  <p className="mt-1.5 text-sm text-slate-400">
                    {activeCategory.description}
                  </p>
                )}
                <p className="mt-3 text-xs font-medium text-amber-300/90">
                  {eventState.status === 'tie_breaker'
                    ? 'Escolha entre os finalistas empatados:'
                    : 'Toque em quem merece este prêmio:'}
                </p>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-3.5 sm:grid-cols-3">
                {eligibleCandidates.map((candidate) => {
                  const isSelected = selectedCandidateId === candidate.id;
                  return (
                    <button
                      key={candidate.id}
                      type="button"
                      onClick={() => setSelectedCandidateId(candidate.id)}
                      aria-pressed={isSelected}
                      className={`relative min-h-[144px] rounded-2xl p-4 flex flex-col items-center justify-center gap-3 text-center transition-all active:scale-[0.98] ${
                        isSelected
                          ? 'bg-amber-400/15 border-2 border-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.18)]'
                          : 'bg-slate-900 border border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      {isSelected && (
                        <span className="absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-amber-400 text-slate-950">
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </span>
                      )}
                      <ParticipantAvatar
                        name={candidate.name}
                        avatarUrl={candidate.avatar_url}
                        size="lg"
                        goldFrame={isSelected}
                      />
                      <span
                        className={`font-semibold text-sm line-clamp-2 ${
                          isSelected ? 'text-amber-200' : 'text-slate-100'
                        }`}
                      >
                        {candidate.name}
                      </span>
                    </button>
                  );
                })}
              </div>

              {submitError && (
                <p className="mt-4 text-center text-sm text-rose-400" role="alert">
                  {submitError}
                </p>
              )}
            </div>
          )
        ) : eventState.status === 'revealing' ? (
          /* ================= REVEALING SUSPENSE ================= */
          <div className="mx-auto max-w-md pt-10 text-center">
            <div className="rounded-3xl bg-slate-900 border border-amber-400/35 p-8 flex flex-col items-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-amber-400/15 text-amber-400">
                <Tv className="h-8 w-8" />
              </div>
              <h1 className="mt-5 font-display text-2xl sm:text-3xl font-bold text-amber-300">
                Olhe para a TV!
              </h1>
              <p className="mt-2 text-sm text-slate-300">
                Contagem regressiva para revelar o vencedor de{' '}
                <span className="font-semibold text-slate-100">
                  {activeCategory?.title}
                </span>
                .
              </p>
            </div>
          </div>
        ) : eventState.status === 'winner' && activeCategory ? (
          /* ================= WINNER ON MOBILE ================= */
          <div className="mx-auto max-w-md pt-6 text-center">
            <div className="rounded-3xl bg-slate-900 border border-amber-400/40 p-8 flex flex-col items-center shadow-2xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400 mb-2">
                <Crown className="h-4 w-4" />
                <span>Campeão Revelado</span>
              </div>
              <h1 className="font-display text-2xl font-bold text-slate-100">
                {activeCategory.title}
              </h1>

              {winnerParticipant && (
                <>
                  <div className="mt-6">
                    <ParticipantAvatar
                      name={winnerParticipant.name}
                      avatarUrl={winnerParticipant.avatar_url}
                      size="xl"
                      goldFrame
                    />
                  </div>
                  <h2 className="mt-5 font-display text-3xl font-bold text-amber-300">
                    {winnerParticipant.name}
                  </h2>
                  {typeof activeCategory.winner_votes === 'number' && (
                    <p className="mt-1.5 text-sm text-slate-400 tabular-nums">
                      {activeCategory.winner_votes}{' '}
                      {activeCategory.winner_votes === 1 ? 'voto' : 'votos'}
                    </p>
                  )}
                </>
              )}

              <p className="mt-6 text-xs text-slate-400">
                Aguarde o apresentador iniciar a próxima categoria.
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
          <div className="fixed bottom-0 left-0 right-0 z-30 bg-gradient-to-t from-slate-950 via-slate-950/95 to-transparent px-4 pb-4 pt-6">
            <div className="mx-auto max-w-lg">
              <button
                type="button"
                onClick={handleSubmitVote}
                disabled={submitting}
                className="w-full h-12 rounded-xl bg-amber-400 text-slate-950 font-semibold text-sm sm:text-base flex items-center justify-center gap-2 shadow-xl shadow-amber-500/20 hover:bg-amber-300 active:scale-[0.98] transition-all disabled:opacity-60"
              >
                <Check className="h-5 w-5" />
                <span>
                  {submitting
                    ? 'Registrando voto...'
                    : `Confirmar Voto em ${selectedCandidate.name}`}
                </span>
              </button>
            </div>
          </div>
        )}
    </div>
  );
}
