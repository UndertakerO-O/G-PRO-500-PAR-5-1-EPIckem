import {
  GeneratedMatch,
  GeneratedStage,
  StageParticipant,
} from './generator.types';

function getSeedOrder(size: number): number[] {
  let seeds = [1, 2];
  while (seeds.length < size) {
    const nextSize = seeds.length * 2;
    seeds = seeds.flatMap((seed) => [seed, nextSize + 1 - seed]);
  }
  return seeds;
}

export function generateSingleElimination(
  participants: StageParticipant[],
): GeneratedStage {
  if (participants.length < 2) {
    throw new RangeError('Single elimination needs at least two participants');
  }
  const size = 2 ** Math.ceil(Math.log2(participants.length));
  const order = getSeedOrder(size);
  let entrants: (string | null)[] = order.map(
    (seed) => participants[seed - 1]?.id ?? null,
  );
  let resolved = Array.from({ length: size / 2 }, (_, index) => {
    const count = Number(entrants[index * 2] !== null) +
      Number(entrants[index * 2 + 1] !== null);
    return count < 2;
  });
  const matches: GeneratedMatch[] = [];

  for (let round = 1; round <= Math.log2(size); round += 1) {
    const roundMatches: GeneratedMatch[] = [];
    for (let index = 0; index < entrants.length / 2; index += 1) {
      const slots: [string | null, string | null] = [
        entrants[index * 2],
        entrants[index * 2 + 1],
      ];
      const count = Number(slots[0] !== null) + Number(slots[1] !== null);
      const canResolve = round === 1
        ? count < 2
        : resolved[index * 2] && resolved[index * 2 + 1];
      const winnerRegistrationId =
        canResolve && count === 1 ? slots[slots[0] ? 0 : 1] : null;
      roundMatches.push({
        round,
        position: index + 1,
        poolIndex: null,
        slots,
        winnerRegistrationId,
      });
    }
    matches.push(...roundMatches);
    if (round < Math.log2(size)) {
      entrants = roundMatches.map((match) => match.winnerRegistrationId);
      resolved = roundMatches.map((match) => {
        const count =
          Number(match.slots[0] !== null) + Number(match.slots[1] !== null);
        return match.winnerRegistrationId !== null || count === 0;
      });
    }
  }

  return { pools: [], matches };
}
