import { DEFAULT_CATEGORIES } from './defaultCategories';
import { supabase } from './supabase';

const ZERO_UUID = '00000000-0000-0000-0000-000000000000';

/**
 * Reseta toda a competição para o próximo evento:
 * - Apaga todos os votos
 * - Volta o event_state para o lobby (round = 1)
 * - Remove todos os participantes (e campeões)
 * - Remove todas as categorias personalizadas e restaura apenas as 10 categorias padrão
 */
export async function resetCompetitionToDefaults(): Promise<void> {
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

  const { error: catSeedErr } = await supabase.from('categories').insert(DEFAULT_CATEGORIES);
  if (catSeedErr) throw catSeedErr;
}
