import { Award, Check, Pencil, Play, Plus, RotateCcw, Sparkles, Trash2, X } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { DEFAULT_CATEGORIES } from '../../lib/defaultCategories';
import { resetCompetitionToDefaults } from '../../lib/resetCompetition';
import { supabase } from '../../lib/supabase';
import type { Category, Participant } from '../../types';

interface CategoriesManagerProps {
  categories: Category[];
  participants: Participant[];
  onRefresh: () => Promise<void>;
  onStartCategory: (categoryId: string) => Promise<void>;
}

export function CategoriesManager({
  categories,
  participants,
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

  const participantMap = new Map(participants.map((p) => [p.id, p]));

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

  const handleRestoreDefaults = async () => {
    if (!supabase) return;
    setSaving(true);
    await supabase.from('categories').insert(DEFAULT_CATEGORIES);
    await onRefresh();
    setSaving(false);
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

  const handleNewCompetition = async () => {
    setResettingCompetition(true);
    setError(null);
    try {
      await resetCompetitionToDefaults();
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
              onClick={handleRestoreDefaults}
              disabled={saving}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-400/15 text-amber-300 border border-amber-400/30 text-xs font-semibold hover:bg-amber-400/25 transition-colors flex items-center gap-2 whitespace-nowrap"
            >
              <Sparkles className="h-4 w-4" />
              <span>Carregar 10 Categorias Padrão</span>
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
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-rose-950/60 border border-rose-500/40 px-3 py-1.5">
              <span className="text-xs text-rose-200">
                Apagar campeões, votos, participantes e manter só as 10 categorias padrão?
              </span>
              <button
                type="button"
                onClick={handleNewCompetition}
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
