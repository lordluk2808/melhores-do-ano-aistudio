import { CATEGORY_PACKS, type CategoryPackId } from './defaultCategories';
import { supabase } from './supabase';

const ZERO_UUID = '00000000-0000-0000-0000-000000000000';

/**
 * Troca a base de categorias da cerimônia ('meme' ou 'recognition') mantendo os participantes cadastrados.
 * Limpa votos existentes e retorna o evento ao lobby.
 */
export async function applyCategoryBase(packId: CategoryPackId): Promise<void> {
  if (!supabase) return;

  const { error: votesErr } = await supabase.from('votes').delete().neq('id', ZERO_UUID);
  if (votesErr) throw votesErr;

  const { error: stateErr } = await supabase
    .from('event_state')
    .update({
      status: 'lobby',
      active_category_id: null,
      tied_candidates: [],
      round: 1,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1);
  if (stateErr) throw stateErr;

  const { error: catDelErr } = await supabase.from('categories').delete().neq('id', ZERO_UUID);
  if (catDelErr) throw catDelErr;

  const { error: catSeedErr } = await supabase
    .from('categories')
    .insert(CATEGORY_PACKS[packId].categories);
  if (catSeedErr) throw catSeedErr;
}

/**
 * Reseta toda a competição para o próximo evento:
 * - Apaga todos os votos
 * - Volta o event_state para o lobby (round = 1)
 * - Remove todos os participantes (e campeões)
 * - Remove todas as categorias atuais e restaura as 10 categorias da base escolhida
 */
export async function resetCompetitionToDefaults(packId: CategoryPackId = 'meme'): Promise<void> {
  if (!supabase) return;

  const { error: votesErr } = await supabase.from('votes').delete().neq('id', ZERO_UUID);
  if (votesErr) throw votesErr;

  const { error: stateErr } = await supabase
    .from('event_state')
    .update({
      status: 'lobby',
      active_category_id: null,
      tied_candidates: [],
      round: 1,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1);
  if (stateErr) throw stateErr;

  const { error: partErr } = await supabase.from('participants').delete().neq('id', ZERO_UUID);
  if (partErr) throw partErr;

  const { error: catDelErr } = await supabase.from('categories').delete().neq('id', ZERO_UUID);
  if (catDelErr) throw catDelErr;

  const { error: catSeedErr } = await supabase
    .from('categories')
    .insert(CATEGORY_PACKS[packId].categories);
  if (catSeedErr) throw catSeedErr;
}
