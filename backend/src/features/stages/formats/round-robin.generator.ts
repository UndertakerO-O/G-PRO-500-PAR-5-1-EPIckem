import {
  GeneratedMatch,
  GeneratedPool,
  GeneratedStage,
  StageParticipant,
} from './generator.types';

export function generateRoundRobin(
  participants: StageParticipant[],
  poolCount = 1,
): GeneratedStage {
  if (
    participants.length < 2 ||
    !Number.isInteger(poolCount) ||
    poolCount < 1 ||
    poolCount > Math.floor(participants.length / 2)
  ) {
    throw new RangeError(
      'Round robin requires at least two participants and at least two per pool',
    );
  }
  const grouped: StageParticipant[][] = Array.from(
    { length: poolCount },
    () => [],
  );
  participants.forEach((participant, index) => {
    grouped[index % poolCount].push(participant);
  });

  const pools: GeneratedPool[] = grouped.map((members, index) => ({
    name: `Pool ${index + 1}`,
    position: index + 1,
    registrationIds: members.map(({ id }) => id),
  }));
  const matches: GeneratedMatch[] = [];
  const positionByRound: number[] = [];

  grouped.forEach((members, poolIndex) => {
    const rotation: (string | null)[] = members.map(({ id }) => id);
    if (rotation.length % 2 !== 0) rotation.push(null);
    const rounds = rotation.length - 1;

    for (let round = 1; round <= rounds; round += 1) {
      for (let index = 0; index < rotation.length / 2; index += 1) {
        const first = rotation[index];
        const second = rotation[rotation.length - 1 - index];
        if (first === null || second === null) continue;
        positionByRound[round - 1] = (positionByRound[round - 1] ?? 0) + 1;
        const position = positionByRound[round - 1];
        matches.push({
          round,
          position,
          poolIndex,
          slots: [first, second],
          winnerRegistrationId: null,
        });
      }

      const fixed = rotation[0];
      const rest = rotation.slice(1);
      rest.unshift(rest.pop()!);
      rotation.splice(0, rotation.length, fixed, ...rest);
    }
  });

  return { pools, matches };
}
