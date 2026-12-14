import confetti from 'canvas-confetti';
import { Award, Crown, Medal, RotateCcw, Trophy } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { playWinnerFanfare } from '../../lib/sound';
import { type CategoryPackId, detectActiveCategoryPack } from '../../lib/defaultCategories';
import { resetCompetitionToDefaults } from '../../lib/resetCompetition';
import { computeStandings, type ParticipantStanding } from '../../lib/standings';
import type { Category, Participant, Vote } from '../../types';
import { ParticipantAvatar } from '../ParticipantAvatar';

interface FinalPodiumProps {
  participants: Participant[];
  categories: Category[];
  votes: Vote[];
  muted: boolean;
  onShowLobby: () => void;
  onRefresh: () => Promise<void>;
}

function PodiumColumn({
  entry,
  place,
}: {
  entry: ParticipantStanding;
  place: 1 | 2 | 3;
}) {
  const isFirst = place === 1;
  const isSecond = place === 2;

  const orderClass = isFirst
    ? 'order-1 md:order-2'
    : isSecond
    ? 'order-2 md:order-1'
    : 'order-3 md:order-3';

  const pedestalHeightClass = isFirst
    ? 'md:min-h-[172px]'
    : isSecond
    ? 'md:min-h-[126px]'
    : 'md:min-h-[92px]';

  const pedestalStyle = isFirst
    ? 'gala-card-gold border-[#D4AF37]/70 bg-gradient-to-b from-[#D4AF37]/20 via-[#121218]/90 to-[#070709]/95'
    : isSecond
    ? 'gala-card border-slate-300/45 bg-gradient-to-b from-slate-300/12 via-[#121218]/85 to-[#070709]/95'
    : 'gala-card border-amber-700/50 bg-gradient-to-b from-amber-700/15 via-[#121218]/85 to-[#070709]/95';

  const ringClass = isFirst
    ? 'shimmer-gold p-1.5 bg-gradient-to-br from-[#F3E5AB] via-[#D4AF37] to-[#FBBF24] shadow-[0_0_45px_rgba(212,175,55,0.45)]'
    : isSecond
    ? 'p-1 bg-gradient-to-br from-slate-100 via-slate-300 to-slate-500 shadow-[0_0_28px_rgba(203,213,225,0.22)]'
    : 'p-1 bg-gradient-to-br from-amber-300 via-amber-600 to-amber-800 shadow-[0_0_24px_rgba(180,83,9,0.22)]';

  const delay = isFirst ? 0.35 : isSecond ? 0.2 : 0.08;

  return (
    <motion.div
      initial={{ opacity: 0, y: 28 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay, ease: [0.16, 1, 0.3, 1] }}
      className={`flex flex-col items-center ${orderClass}`}
    >
      {/* Badge above portrait */}
      <div className="mb-3 flex items-center gap-1.5">
        {isFirst ? (
          <Crown className="h-7 w-7 text-[#FBBF24] drop-shadow-[0_0_12px_rgba(251,191,36,0.65)]" />
        ) : (
          <Medal
            className={`h-5 w-5 ${isSecond ? 'text-slate-300' : 'text-amber-600'}`}
          />
        )}
        <span
          className={`font-display text-sm font-bold tracking-[0.18em] uppercase ${
            isFirst
              ? 'text-[#F3E5AB]'
              : isSecond
              ? 'text-slate-200'
              : 'text-amber-400/90'
          }`}
        >
          {place}º Lugar
        </span>
      </div>

      {/* Portrait */}
      <div className={`relative rounded-full ${ringClass}`}>
        <ParticipantAvatar
          name={entry.participant.name}
          avatarUrl={entry.participant.avatar_url}
          size={isFirst ? 'hero' : 'xl'}
          className="ring-4 ring-[#070709]"
        />
      </div>

      {/* Name & Stats */}
      <h2
        className={`mt-4 font-display font-bold text-center [text-wrap:balance] ${
          isFirst
            ? 'text-2xl sm:text-3xl text-liquid-gold'
            : 'text-xl sm:text-2xl text-slate-100'
        }`}
      >
        {entry.participant.name}
      </h2>

      <p className="mt-1 text-xs sm:text-sm text-slate-300 tabular-nums">
        <span className="font-semibold text-[#F3E5AB]">{entry.trophies}</span>{' '}
        {entry.trophies === 1 ? 'troféu' : 'troféus'}
        <span aria-hidden="true" className="mx-1.5 text-[#D4AF37]">·</span>
        <span>
          {entry.totalVotes} {entry.totalVotes === 1 ? 'voto' : 'votos'}
        </span>
      </p>

      {/* Pedestal Block */}
      <div
        className={`mt-4 w-full rounded-t-3xl rounded-b-xl px-4 py-5 flex flex-col items-center justify-center text-center ${pedestalStyle} ${pedestalHeightClass}`}
      >
        <div
          className={`font-display text-4xl sm:text-5xl font-extrabold tabular-nums ${
            isFirst
              ? 'text-liquid-gold'
              : isSecond
              ? 'text-slate-200'
              : 'text-amber-500'
          }`}
        >
          {place}º
        </div>
        {entry.wonTitles.length > 0 && (
          <p className="mt-2 text-xs text-slate-300/90 line-clamp-2 max-w-[220px]">
            {entry.wonTitles.join(' · ')}
          </p>
        )}
      </div>
    </motion.div>
  );
}

export function FinalPodium({
  participants,
  categories,
  votes,
  muted,
  onShowLobby,
  onRefresh,
}: FinalPodiumProps) {
  const [confirmNewCompetition, setConfirmNewCompetition] = useState(false);
  const [resettingCompetition, setResettingCompetition] = useState(false);
  const detectedPack = detectActiveCategoryPack(categories);
  const [resetPackId, setResetPackId] = useState<CategoryPackId>(
    detectedPack === 'recognition' ? 'recognition' : 'meme'
  );

  const standings = useMemo(
    () => computeStandings(participants, categories, votes),
    [participants, categories, votes]
  );

  const top3 = standings.slice(0, 3);
  const others = standings.slice(3);

  // Build enough copies of `others` for a seamless full-width marquee loop
  const paradeUnit = useMemo(() => {
    if (others.length === 0) return [];
    const copies = Math.max(1, Math.ceil(6 / others.length));
    const unit: ParticipantStanding[] = [];
    for (let i = 0; i < copies; i++) {
      unit.push(...others);
    }
    return unit;
  }, [others]);

  useEffect(() => {
    playWinnerFanfare(muted);

    const metallicColors = ['#F3E5AB', '#D4AF37', '#FBBF24', '#E2E8F0', '#FFFFFF'];
    confetti({
      particleCount: 140,
      spread: 95,
      origin: { y: 0.52 },
      colors: metallicColors,
    });

    const t = setTimeout(() => {
      confetti({
        particleCount: 70,
        angle: 60,
        spread: 60,
        origin: { x: 0.1, y: 0.65 },
        colors: metallicColors,
      });
      confetti({
        particleCount: 70,
        angle: 120,
        spread: 60,
        origin: { x: 0.9, y: 0.65 },
        colors: metallicColors,
      });
    }, 350);

    return () => clearTimeout(t);
  }, [muted]);

  const handleNewCompetition = async () => {
    setResettingCompetition(true);
    try {
      await resetCompetitionToDefaults(resetPackId);
      setConfirmNewCompetition(false);
      await onRefresh();
    } finally {
      setResettingCompetition(false);
    }
  };

  return (
    <div className="space-y-12 pb-6">
      {/* Podium Header */}
      <div className="text-center max-w-2xl mx-auto">
        <div className="inline-flex items-center gap-2 text-[#D4AF37]">
          <Trophy className="h-5 w-5" />
          <span className="text-xs font-semibold uppercase tracking-[0.26em]">
            Grande Encerramento
          </span>
        </div>
        <h1 className="mt-2 font-display text-4xl sm:text-5xl lg:text-6xl font-bold text-liquid-gold [text-wrap:balance]">
          Pódio Oficial da Família
        </h1>
        <p className="mt-2.5 text-sm sm:text-base text-slate-300 tracking-wide">
          Todas as categorias foram premiadas. Confira os três maiores campeões da noite!
        </p>
      </div>

      {/* Top 3 Podium */}
      {top3.length > 0 && (
        <div className="mx-auto max-w-4xl grid grid-cols-1 gap-6 md:grid-cols-3 md:items-end pt-2">
          {top3[1] && <PodiumColumn entry={top3[1]} place={2} />}
          {top3[0] && <PodiumColumn entry={top3[0]} place={1} />}
          {top3[2] && <PodiumColumn entry={top3[2]} place={3} />}
        </div>
      )}

      {/* Desfile dos Outros Participantes Passando pela Tela */}
      {others.length > 0 && (
        <div className="pt-4">
          <div className="text-center mb-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#D4AF37]">
              Créditos Finais · Elenco Participante
            </p>
          </div>

          <div className="parade-mask relative w-full overflow-hidden py-3">
            <div className="parade-track gap-5">
              {[...paradeUnit, ...paradeUnit].map((entry, idx) => (
                <div
                  key={`${entry.participant.id}-${idx}`}
                  className="gala-card-gold shrink-0 w-68 sm:w-72 rounded-2xl px-4 py-3.5 flex items-center gap-3.5"
                >
                  <div className="shrink-0 flex flex-col items-center justify-center min-w-[3.25rem] pr-3 border-r border-[#D4AF37]/25">
                    <span className="font-display text-3xl font-extrabold leading-none text-liquid-gold tabular-nums">
                      {entry.rank}º
                    </span>
                    <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.18em] text-[#D4AF37]/85">
                      lugar
                    </span>
                  </div>
                  <ParticipantAvatar
                    name={entry.participant.name}
                    avatarUrl={entry.participant.avatar_url}
                    size="md"
                    goldFrame
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-base font-bold text-[#F3E5AB] truncate">
                      {entry.participant.name}
                    </p>
                    <p className="text-xs text-slate-300 tabular-nums">
                      {entry.totalVotes} {entry.totalVotes === 1 ? 'voto' : 'votos'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="border-t border-[#D4AF37]/20 pt-8 flex flex-wrap items-center justify-center gap-4">
        {confirmNewCompetition ? (
          <div className="flex flex-wrap items-center justify-center gap-2.5 rounded-2xl bg-rose-950/60 border border-rose-500/40 px-4 py-2.5">
            <span className="text-xs sm:text-sm text-rose-200">
              Resetar tudo e iniciar nova competição com:
            </span>
            <select
              aria-label="Base da nova competição"
              value={resetPackId}
              onChange={(e) => setResetPackId(e.target.value as CategoryPackId)}
              className="min-h-[38px] rounded-xl bg-[#070709] border border-rose-400/40 px-3 text-xs font-medium text-[#F3E5AB] focus:outline-none"
            >
              <option value="meme">10 Categorias Meme</option>
              <option value="recognition">10 Reconhecimentos</option>
            </select>
            <button
              type="button"
              disabled={resettingCompetition}
              onClick={handleNewCompetition}
              className="min-h-[40px] px-4 rounded-xl bg-rose-500 text-white text-xs font-semibold hover:bg-rose-400 whitespace-nowrap"
            >
              {resettingCompetition ? 'Resetando...' : 'Confirmar Nova Competição'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmNewCompetition(false)}
              className="min-h-[40px] px-3 text-xs text-slate-300 hover:text-white"
            >
              Cancelar
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setConfirmNewCompetition(true)}
              className="btn-liquid-gold shimmer-gold min-h-[48px] px-6 py-3 rounded-xl text-sm sm:text-base font-bold transition-all inline-flex items-center gap-2 whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Nova Competição (Resetar Tudo)</span>
            </button>

            <button
              type="button"
              onClick={onShowLobby}
              className="gala-card min-h-[48px] px-5 py-3 rounded-xl text-sm font-medium text-slate-200 hover:text-[#F3E5AB] transition-colors inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Award className="h-4 w-4 text-[#D4AF37]" />
              <span>Ver Categorias / Repetir</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
