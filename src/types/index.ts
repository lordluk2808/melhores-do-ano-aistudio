export type EventStatus = 'lobby' | 'voting' | 'tie_breaker' | 'revealing' | 'winner';

export interface Participant {
  id: string;
  name: string;
  avatar_url: string | null;
  created_at: string;
}

export interface Category {
  id: string;
  title: string;
  description: string;
  display_order: number;
  winner_id: string | null;
  winner_votes: number | null;
  created_at: string;
}

export interface EventState {
  id: number;
  status: EventStatus;
  active_category_id: string | null;
  tied_candidates: string[];
  round: number;
  updated_at: string;
}

export interface Vote {
  id: string;
  category_id: string;
  voter_id: string;
  candidate_id: string;
  round: number;
  created_at: string;
}
