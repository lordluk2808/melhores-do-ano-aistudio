import type { Category, Participant, Vote } from '../types';

export interface ParticipantStanding {
  participant: Participant;
  rank: number;
  trophies: number;
  totalVotes: number;
  wonTitles: string[];
}

export function computeStandings(
  participants: Participant[],
  categories: Category[],
  votes: Vote[]
): ParticipantStanding[] {
  const trophiesByParticipant = new Map<string, string[]>();
  const votesByParticipant = new Map<string, number>();

  categories.forEach((cat) => {
    if (cat.winner_id) {
      const list = trophiesByParticipant.get(cat.winner_id) || [];
      list.push(cat.title);
      trophiesByParticipant.set(cat.winner_id, list);
    }
  });

  votes.forEach((vote) => {
    votesByParticipant.set(
      vote.candidate_id,
      (votesByParticipant.get(vote.candidate_id) || 0) + 1
    );
  });

  const sorted = [...participants]
    .map((participant) => {
      const wonTitles = trophiesByParticipant.get(participant.id) || [];
      return {
        participant,
        trophies: wonTitles.length,
        totalVotes: votesByParticipant.get(participant.id) || 0,
        wonTitles,
      };
    })
    .sort((a, b) => {
      if (b.trophies !== a.trophies) return b.trophies - a.trophies;
      if (b.totalVotes !== a.totalVotes) return b.totalVotes - a.totalVotes;
      return a.participant.name.localeCompare(b.participant.name, 'pt-BR');
    });

  return sorted.map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
  }));
}
