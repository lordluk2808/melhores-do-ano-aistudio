import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_CATEGORIES,
  PREVIOUS_DEFAULT_DESCRIPTIONS,
  PREVIOUS_DEFAULT_TITLES,
} from '../lib/defaultCategories';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { Category, EventState, Participant, Vote } from '../types';

export interface CeremonyDataState {
  participants: Participant[];
  categories: Category[];
  eventState: EventState | null;
  votes: Vote[];
  loading: boolean;
  schemaMissing: boolean;
  error: string | null;
  refreshAll: () => Promise<void>;
}

const DEFAULT_EVENT_STATE: EventState = {
  id: 1,
  status: 'lobby',
  active_category_id: null,
  tied_candidates: [],
  round: 1,
  updated_at: new Date().toISOString(),
};

function isMissingTableError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const code = err.code || '';
  const msg = (err.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

export function useCeremonyData(options?: { seedDefaultsIfEmpty?: boolean }): CeremonyDataState {
  const seedDefaults = options?.seedDefaultsIfEmpty ?? false;
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [eventState, setEventState] = useState<EventState | null>(null);
  const [votes, setVotes] = useState<Vote[]>([]);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [schemaMissing, setSchemaMissing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const seedingRef = useRef<boolean>(false);

  const fetchAll = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    try {
      const [partRes, catRes, stateRes, votesRes] = await Promise.all([
        supabase.from('participants').select('*').order('created_at', { ascending: true }),
        supabase
          .from('categories')
          .select('*')
          .order('display_order', { ascending: true })
          .order('created_at', { ascending: true }),
        supabase.from('event_state').select('*').eq('id', 1).maybeSingle(),
        supabase.from('votes').select('*').order('created_at', { ascending: true }),
      ]);

      const firstError = partRes.error || catRes.error || stateRes.error || votesRes.error;
      if (firstError) {
        if (isMissingTableError(firstError)) {
          setSchemaMissing(true);
          setError('As tabelas do banco de dados ainda não foram criadas no Supabase.');
        } else {
          setError(firstError.message);
        }
        setLoading(false);
        return;
      }

      setSchemaMissing(false);
      setError(null);

      let loadedCategories = (catRes.data as Category[]) || [];

      // Auto-seed the 10 pre-defined categories when database is empty on first Host start
      if (seedDefaults && loadedCategories.length === 0 && !seedingRef.current) {
        seedingRef.current = true;
        const { data: inserted, error: seedError } = await supabase
          .from('categories')
          .insert(DEFAULT_CATEGORIES)
          .select('*');

        if (!seedError && inserted) {
          loadedCategories = (inserted as Category[]).sort(
            (a, b) => a.display_order - b.display_order
          );
        }
        seedingRef.current = false;
      } else if (seedDefaults && loadedCategories.length > 0) {
        // Migrate any untouched previous default category titles & descriptions to the updated copy
        const defaultByTitle = new Map(DEFAULT_CATEGORIES.map((d) => [d.title, d.description]));
        const updates: Array<{ id: string; title: string; description: string }> = [];

        loadedCategories = loadedCategories.map((cat) => {
          const mappedTitle = PREVIOUS_DEFAULT_TITLES[cat.title];
          const targetTitle = mappedTitle || cat.title;
          const nextDesc = defaultByTitle.get(targetTitle);
          const prevDesc = PREVIOUS_DEFAULT_DESCRIPTIONS[cat.title];

          const isDefaultDescription =
            Boolean(nextDesc) && (cat.description === nextDesc || cat.description === prevDesc);

          const shouldUpdateTitle = Boolean(mappedTitle) && isDefaultDescription;
          const shouldUpdateDesc = Boolean(nextDesc) && Boolean(prevDesc) && cat.description === prevDesc;

          if (shouldUpdateTitle || shouldUpdateDesc) {
            const updatedTitle = shouldUpdateTitle ? targetTitle : cat.title;
            const updatedDesc = shouldUpdateDesc && nextDesc ? nextDesc : cat.description;
            updates.push({ id: cat.id, title: updatedTitle, description: updatedDesc });
            return { ...cat, title: updatedTitle, description: updatedDesc };
          }
          return cat;
        });

        if (updates.length > 0) {
          await Promise.all(
            updates.map((u) =>
              supabase!
                .from('categories')
                .update({ title: u.title, description: u.description })
                .eq('id', u.id)
            )
          );
        }
      }

      let currentEventState = (stateRes.data as EventState | null) || null;
      if (!currentEventState) {
        const { data: upsertedState } = await supabase
          .from('event_state')
          .upsert({ id: 1, status: 'lobby', active_category_id: null, tied_candidates: [], round: 1 })
          .select('*')
          .single();
        currentEventState = (upsertedState as EventState) || DEFAULT_EVENT_STATE;
      }

      setParticipants((partRes.data as Participant[]) || []);
      setCategories(loadedCategories);
      setEventState(currentEventState);
      setVotes((votesRes.data as Vote[]) || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao conectar com o Supabase');
    } finally {
      setLoading(false);
    }
  }, [seedDefaults]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    fetchAll();

    const channel = supabase
      .channel('melhores-do-ano-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'event_state' },
        (payload) => {
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            setEventState(payload.new as EventState);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'participants' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const added = payload.new as Participant;
            setParticipants((prev) =>
              prev.some((p) => p.id === added.id) ? prev : [...prev, added]
            );
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new as Participant;
            setParticipants((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
          } else if (payload.eventType === 'DELETE') {
            const deletedId = (payload.old as Partial<Participant>).id;
            if (deletedId) {
              setParticipants((prev) => prev.filter((p) => p.id !== deletedId));
            }
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'categories' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const added = payload.new as Category;
            setCategories((prev) =>
              prev.some((c) => c.id === added.id)
                ? prev
                : [...prev, added].sort((a, b) => a.display_order - b.display_order)
            );
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new as Category;
            setCategories((prev) =>
              prev
                .map((c) => (c.id === updated.id ? updated : c))
                .sort((a, b) => a.display_order - b.display_order)
            );
          } else if (payload.eventType === 'DELETE') {
            const deletedId = (payload.old as Partial<Category>).id;
            if (deletedId) {
              setCategories((prev) => prev.filter((c) => c.id !== deletedId));
            }
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'votes' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const added = payload.new as Vote;
            setVotes((prev) => (prev.some((v) => v.id === added.id) ? prev : [...prev, added]));
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new as Vote;
            setVotes((prev) => prev.map((v) => (v.id === updated.id ? updated : v)));
          } else if (payload.eventType === 'DELETE') {
            const deletedId = (payload.old as Partial<Vote>).id;
            if (deletedId) {
              setVotes((prev) => prev.filter((v) => v.id !== deletedId));
            } else {
              fetchAll();
            }
          }
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          fetchAll();
        }
      });

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchAll();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      supabase?.removeChannel(channel);
    };
  }, [fetchAll]);

  return {
    participants,
    categories,
    eventState,
    votes,
    loading,
    schemaMissing,
    error,
    refreshAll: fetchAll,
  };
}
