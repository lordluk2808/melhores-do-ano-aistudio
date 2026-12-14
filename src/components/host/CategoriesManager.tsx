import { Award, Check, Heart, Laugh, Pencil, Play, Plus, RotateCcw, Sparkles, Trash2, X } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import {
  CATEGORY_PACKS,
  type CategoryPackId,
  detectActiveCategoryPack,
  getCategoryOriginLabel,
} from '../../lib/defaultCategories';
import { applyCategoryBase, resetCompetitionToDefaults } from '../../lib/resetCompetition';
import { supabase } from '../../lib/supabase';
import type { Category, Participant, Vote } from '../../types';

interface CategoriesManagerProps {
  categories: Category[];
  participants: Participant[];
  votes: Vote[];
  onRefresh: () => Promise<void>;
  onStartCategory: (categoryId: string) => Promise<void>;
}

export function CategoriesManager({
  categories,
  participants,
  votes,
  onRefresh,
  onStartCategory,
}: CategoriesManagerProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmNewCompetition, setConfirmNewCompetition] = useState(false);
  const [resettingCompetition, setResettingCompetition] = useState(false);
  const [switchingPack, setSwitchingPack] = useState<CategoryPackId | null>(null);
  const [pendingPackSwitch, setPendingPackSwitch] = useState<CategoryPackId | null>(null);
  const [resetPackId, setResetPackId] = useState<CategoryPackId>('meme');

  const participantMap = new Map(participants.map((p) => [p.id, p]));
  const activePack = detectActiveCategoryPack(categories);
  const hasProgress = votes.length > 0 || categories.some((c) => Boolean(c.winner_id));

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Informe o título da categoria.');
      return;
    }

    setSaving(true);
    setError(null);
    const nextOrder =
      categories.reduce((max, c) => Math.max(max, c.display_order || 0), 0) + 1;

    const { error: insertError } = await supabase.from('categories').insert({
      title: trimmedTitle,
      description: description.trim(),
      display_order: nextOrder,
    });

    if (insertError) {
      setError(insertError.message);
    } else {
      setTitle('');
      setDescription('');
      await onRefresh();
    }
    setSaving(false);
  };

  const startEdit = (cat: Category) => {
    setEditingId(cat.id);
    setEditTitle(cat.title);
    setEditDescription(cat.description);
    setConfirmDeleteId(null);
    setError(null);
  };

  const handleSaveEdit = async (id: string) => {
    if (!supabase) return;
    const trimmed = editTitle.trim();
    if (!trimmed) {
      setError('O título da categoria não pode ficar vazio.');
      return;
    }

    setSaving(true);
    const { error: updateError } = await supabase
      .from('categories')
      .update({
        title: trimmed,
        description: editDescription.trim(),
      })
      .eq('id', id);

    if (updateError) {
      setError(updateError.message);
    } else {
      setEditingId(null);
      await onRefresh();
    }
    setSaving(false);
  };

  const handleDelete = async (id: string) => {
    if (!supabase) return;
    const { error: delError } = await supabase.from('categories').delete().eq('id', id);
    if (delError) {
      setError(delError.message);
    } else {
      setConfirmDeleteId(null);
      await onRefresh();
    }
  };

  const handleSwitchBase = async (packId: CategoryPackId, confirmed = false) => {
    if (!supabase) return;
    if (hasProgress && !confirmed) {
      setPendingPackSwitch(packId);
      return;
    }

    setSwitchingPack(packId);
    setError(null);
    try {
      await applyCategoryBase(packId);
      setPendingPackSwitch(null);
      setResetPackId(packId);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao trocar a base da cerimônia.');
    } finally {
      setSwitchingPack(null);
    }
  };

  const handleResetCeremony = async () => {
    if (!supabase) return;
    setResetting(true);
    await supabase.from('votes').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await supabase
      .from('categories')
      .update({ winner_id: null, winner_votes: null })
      .neq('id', '00000000-0000-0000-0000-000000000000');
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

    setConfirmReset(false);
    setResetting(false);
    await onRefresh();
  };

  const handleNewCompetition = async (packId: CategoryPackId) => {
    setResettingCompetition(true);
    setError(null);
    try {
      await resetCompetitionToDefaults(packId);
      setConfirmNewCompetition(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao preparar nova competição.');
    } finally {
      setResettingCompetition(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D4AF37]/20 pb-6">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
            Roteiro da Premiação
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-liquid-gold">
            Categorias da Premiação
          </h1>
          <p className="mt-1.5 text-sm text-slate-300">
            Personalize os troféus da noite, edite títulos ou crie novas categorias para a família.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {categories.length === 0 && (
            <button
              type="button"
              onClick={() => handleSwitchBase('meme', true)}
              disabled={switchingPack !== null}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-400/15 text-amber-300 border border-amber-400/30 text-xs font-semibold hover:bg-amber-400/25 transition-colors flex items-center gap-2 whitespace-nowrap"
            >
              <Sparkles className="h-4 w-4" />
              <span>Carregar Categorias Meme</span>
            </button>
          )}

          {confirmReset ? (
            <div className="flex items-center gap-2 rounded-xl bg-rose-950/50 border border-rose-500/30 px-3 py-1.5">
              <span className="text-xs text-rose-200">Zerar votos e vencedores?</span>
              <button
                type="button"
                onClick={handleResetCeremony}
                disabled={resetting}
                className="min-h-[36px] px-3 rounded-lg bg-rose-500 text-white text-xs font-semibold hover:bg-rose-400"
              >
                {resetting ? 'Zerando...' : 'Confirmar'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[36px] px-2 text-xs text-slate-300 hover:text-white"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setConfirmReset(true);
                setConfirmNewCompetition(false);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 text-xs font-medium hover:bg-slate-800 hover:text-slate-100 transition-colors flex items-center gap-2 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Zerar Votos</span>
            </button>
          )}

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
                onClick={() => handleNewCompetition(resetPackId)}
                disabled={resettingCompetition}
                className="min-h-[36px] px-3 rounded-lg bg-rose-500 text-white text-xs font-semibold hover:bg-rose-400 whitespace-nowrap"
              >
                {resettingCompetition ? 'Resetando...' : 'Confirmar Reset Total'}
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
                setConfirmReset(false);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-950/40 border border-rose-500/35 text-rose-200 text-xs font-semibold hover:bg-rose-950/70 transition-colors flex items-center gap-2 whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5 text-rose-400" />
              <span>Nova Competição</span>
            </button>
          )}
        </div>
      </div>

      {/* Seletor de Base da Cerimônia (Meme vs Reconhecimentos) */}
      <section className="mt-8 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
              Escolha do Apresentador
            </p>
            <h2 className="mt-0.5 font-display text-xl font-bold text-[#F3E5AB]">
              Base da Cerimônia
            </h2>
          </div>
          <p className="text-xs text-slate-400">
            Selecione qual pacote de 10 categorias usar como base (os participantes são mantidos).
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {(['meme', 'recognition'] as CategoryPackId[]).map((packId) => {
            const pack = CATEGORY_PACKS[packId];
            const isActive = activePack === packId;
            const isSwitching = switchingPack === packId;
            const Icon = packId === 'meme' ? Laugh : Heart;

            return (
              <div
                key={packId}
                className={`rounded-3xl p-5 flex flex-col justify-between gap-4 transition-all ${
                  isActive
                    ? 'gala-card-gold ring-1 ring-[#D4AF37]/60'
                    : 'gala-card hover:border-[#D4AF37]/45'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-[#F3E5AB]">
                        <Icon className="h-5 w-5 text-[#D4AF37]" />
                      </div>
                      <div>
                        <h3 className="font-display text-lg font-bold text-[#F3E5AB]">
                          {pack.name}
                        </h3>
                        <p className="text-[11px] uppercase tracking-[0.16em] text-[#D4AF37]/85">
                          10 categorias
                        </p>
                      </div>
                    </div>

                    {isActive && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#F3E5AB]">
                        <Check className="h-4 w-4 text-[#D4AF37]" />
                        <span>Base Ativa</span>
                      </span>
                    )}
                  </div>

                  <p className="text-sm text-slate-300 leading-relaxed">{pack.subtitle}</p>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1 border-t border-[#D4AF37]/15">
                  <span className="text-xs text-slate-400 truncate">
                    Ex: {pack.categories.slice(0, 2).map((c) => c.title).join(', ')}...
                  </span>

                  <button
                    type="button"
                    disabled={switchingPack !== null || isActive}
                    onClick={() => handleSwitchBase(packId)}
                    className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                      isActive
                        ? 'bg-[#D4AF37]/15 text-[#F3E5AB]/70 border border-[#D4AF37]/25 cursor-default'
                        : 'btn-liquid-gold shimmer-gold'
                    }`}
                  >
                    {isSwitching
                      ? 'Aplicando...'
                      : isActive
                      ? 'Em Uso'
                      : 'Usar como Base'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {pendingPackSwitch && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber-950/40 border border-[#D4AF37]/40 px-4 py-3">
            <p className="text-xs sm:text-sm text-[#F3E5AB]">
              Já existem votos ou vencedores registrados. Trocar para{' '}
              <strong>{CATEGORY_PACKS[pendingPackSwitch].name}</strong> apagará os votos atuais das categorias (mantendo os participantes).
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={switchingPack !== null}
                onClick={() => handleSwitchBase(pendingPackSwitch, true)}
                className="btn-liquid-gold min-h-[38px] px-4 rounded-xl text-xs font-bold whitespace-nowrap"
              >
                {switchingPack ? 'Trocando...' : 'Confirmar Troca'}
              </button>
              <button
                type="button"
                onClick={() => setPendingPackSwitch(null)}
                className="min-h-[38px] px-3 text-xs text-slate-300 hover:text-white"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Formulário Nova Categoria */}
      <form
        onSubmit={handleAddCategory}
        className="gala-card mt-8 rounded-3xl p-6"
      >
        <div className="flex items-center gap-2.5 mb-5">
          <Award className="h-5 w-5 text-[#D4AF37]" />
          <h2 className="text-base font-semibold text-[#F3E5AB]">Nova Categoria</h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
          <div className="md:col-span-5">
            <label htmlFor="cat-title" className="block text-xs font-medium text-slate-300 mb-2">
              Título da categoria
            </label>
            <input
              id="cat-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Melhor Contador de Piadas"
              className="w-full min-h-[44px] rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="md:col-span-5">
            <label htmlFor="cat-desc" className="block text-xs font-medium text-slate-300 mb-2">
              Descrição / Subtítulo
            </label>
            <input
              id="cat-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: Quem garantiu as melhores risadas no almoço"
              className="w-full min-h-[44px] rounded-xl bg-slate-950 border border-slate-800 px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="btn-liquid-gold shimmer-gold w-full min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-bold transition-all flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>{saving ? 'Salvando...' : 'Criar'}</span>
            </button>
          </div>
        </div>

        {error && (
          <p className="mt-3 text-sm text-rose-400" role="alert">
            {error}
          </p>
        )}
      </form>

      {/* Lista de Categorias */}
      <div className="mt-8 space-y-3">
        {categories.map((cat, index) => {
          const isEditing = editingId === cat.id;
          const isConfirmingDelete = confirmDeleteId === cat.id;
          const winner = cat.winner_id ? participantMap.get(cat.winner_id) : null;

          return (
            <div
              key={cat.id}
              className="gala-card rounded-2xl p-5 transition-colors hover:border-[#D4AF37]/50"
            >
              {isEditing ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      aria-label="Editar título"
                      className="min-h-[44px] rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      aria-label="Editar descrição"
                      placeholder="Descrição"
                      className="min-h-[44px] rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="min-h-[40px] px-3.5 rounded-lg text-xs font-medium text-slate-400 hover:text-slate-200"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveEdit(cat.id)}
                      disabled={saving}
                      className="min-h-[40px] px-4 rounded-lg bg-amber-400 text-slate-950 text-xs font-semibold hover:bg-amber-300 flex items-center gap-1.5"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Salvar Alterações</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-400 tabular-nums">
                      <span className="font-semibold text-amber-400">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      {getCategoryOriginLabel(cat.title) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#F3E5AB]/75">
                            {getCategoryOriginLabel(cat.title)}
                          </span>
                        </>
                      )}
                      {winner && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-400 font-medium">
                            Vencedor: {winner.name}
                            {typeof cat.winner_votes === 'number'
                              ? ` (${cat.winner_votes} ${cat.winner_votes === 1 ? 'voto' : 'votos'})`
                              : ''}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="mt-1 font-display text-xl font-semibold text-slate-100">
                      {cat.title}
                    </h3>
                    {cat.description && (
                      <p className="mt-0.5 text-sm text-slate-400">{cat.description}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onStartCategory(cat.id)}
                      disabled={participants.length < 2}
                      title={
                        participants.length < 2
                          ? 'Cadastre pelo menos 2 participantes para iniciar'
                          : 'Abrir votação desta categoria no palco'
                      }
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-400/10 border border-amber-400/30 text-amber-300 text-xs font-semibold hover:bg-amber-400 hover:text-slate-950 transition-colors flex items-center gap-1.5 whitespace-nowrap disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>Apresentar</span>
                    </button>

                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleDelete(cat.id)}
                          className="min-h-[44px] px-3 rounded-xl bg-rose-500/20 text-rose-300 text-xs font-medium hover:bg-rose-500/30"
                        >
                          Excluir
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          aria-label="Cancelar exclusão"
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-800"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => startEdit(cat)}
                          aria-label={`Editar ${cat.title}`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-800 hover:text-amber-300 transition-colors"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(cat.id)}
                          aria-label={`Excluir ${cat.title}`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-800 hover:text-rose-400 transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
