import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MatchSideResult, MatchStatus, StageFormat } from '@prisma/client';
import { Prisma } from '@prisma/client';
import { ResultProgressionService } from '../src/features/matches/result-progression.service';
import { generateRoundRobin } from '../src/features/stages/formats/round-robin.generator';
import { generateSingleElimination } from '../src/features/stages/formats/single-elimination.generator';

describe('single elimination generation', () => {
  it('creates a complete bracket for four participants', () => {
    const stage = generateSingleElimination(
      ['a', 'b', 'c', 'd'].map((id) => ({ id })),
    );

    assert.equal(stage.matches.length, 3);
    assert.deepEqual(
      stage.matches.map(({ round }) => round),
      [1, 1, 2],
    );
    assert.ok(stage.matches.every(({ slots }) => slots.length === 2));
  });

  it('awards byes and advances their participants in a five player bracket', () => {
    const stage = generateSingleElimination(
      ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id })),
    );
    const byes = stage.matches.filter(
      ({ round, winnerRegistrationId }) => round === 1 && winnerRegistrationId,
    );

    assert.equal(stage.matches.length, 7);
    assert.equal(byes.length, 3);
    assert.ok(byes.every(({ slots, winnerRegistrationId }) =>
      slots.includes(winnerRegistrationId),
    ));
  });

  it('rejects fewer than two participants', () => {
    assert.throws(() => generateSingleElimination([{ id: 'a' }]), RangeError);
  });
});

describe('round robin generation', () => {
  it('creates every pairing exactly once in a single pool', () => {
    const stage = generateRoundRobin(
      ['a', 'b', 'c', 'd'].map((id) => ({ id })),
    );
    const pairings = stage.matches.map(({ slots }) => [...slots].sort().join(':'));

    assert.equal(stage.pools.length, 1);
    assert.equal(stage.matches.length, 6);
    assert.equal(new Set(pairings).size, 6);
  });

  it('splits participants across pools and creates matches within each pool', () => {
    const stage = generateRoundRobin(
      ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id })),
      2,
    );

    assert.equal(stage.pools.length, 2);
    assert.deepEqual(stage.pools.map(({ registrationIds }) => registrationIds.length), [3, 2]);
    assert.equal(stage.matches.length, 4);
    assert.ok(stage.matches.every(({ poolIndex, slots }) =>
      slots.every((id) => stage.pools[poolIndex!].registrationIds.includes(id!)),
    ));
  });

  it('rejects pools that would contain fewer than two participants', () => {
    assert.throws(
      () => generateRoundRobin([{ id: 'a' }, { id: 'b' }], 2),
      RangeError,
    );
  });
});

describe('result progression', () => {
  it('updates the bracket and clears downstream results after a winner changes', async () => {
    const matches = [
      {
        id: 'semifinal', stageId: 'stage', round: 1, position: 1,
        status: MatchStatus.COMPLETED,
        sides: [
          { id: 'semi-1', slot: 1, registrationId: 'old-winner', score: 2, result: MatchSideResult.WIN },
          { id: 'semi-2', slot: 2, registrationId: 'other', score: 1, result: MatchSideResult.LOSS },
        ],
      },
      {
        id: 'final', stageId: 'stage', round: 2, position: 1,
        status: MatchStatus.COMPLETED, startedAt: new Date(), endedAt: new Date(), version: 1,
        sides: [
          { id: 'final-1', slot: 1, registrationId: 'old-winner', score: 3, result: MatchSideResult.WIN },
          { id: 'final-2', slot: 2, registrationId: 'opponent', score: 1, result: MatchSideResult.LOSS },
        ],
      },
      {
        id: 'grand-final', stageId: 'stage', round: 3, position: 1,
        status: MatchStatus.COMPLETED, startedAt: new Date(), endedAt: new Date(), version: 1,
        sides: [
          { id: 'grand-1', slot: 1, registrationId: 'final-winner', score: 2, result: MatchSideResult.WIN },
          { id: 'grand-2', slot: 2, registrationId: 'other-finalist', score: 0, result: MatchSideResult.LOSS },
        ],
      },
    ];
    const tx = {
      match: {
        findFirst: async ({ where }: { where: { round: number; position: number } }) =>
          matches.find((match) => match.round === where.round && match.position === where.position) ?? null,
        update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const match = matches.find(({ id }) => id === where.id)!;
          Object.assign(match, data);
          return match;
        },
      },
      matchSide: {
        update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const side = matches.flatMap(({ sides }) => sides).find(({ id }) => id === where.id)!;
          Object.assign(side, data);
          return side;
        },
        updateMany: async ({ where, data }: { where: { matchId: string; id: { not: string } }; data: Record<string, unknown> }) => {
          const match = matches.find(({ id }) => id === where.matchId)!;
          match.sides.filter(({ id }) => id !== where.id.not).forEach((side) => Object.assign(side, data));
          return { count: 1 };
        },
      },
    } as unknown as Prisma.TransactionClient;

    await new ResultProgressionService().advance(
      tx,
      { stageId: 'stage', round: 1, position: 1, format: StageFormat.SINGLE_ELIMINATION },
      'new-winner',
    );

    assert.equal(matches[1].sides[0].registrationId, 'new-winner');
    assert.equal(matches[1].status, MatchStatus.READY);
    assert.equal(matches[1].sides[0].score, 0);
    assert.equal(matches[1].sides[0].result, MatchSideResult.PENDING);
    assert.equal(matches[2].sides[0].registrationId, null);
    assert.equal(matches[2].status, MatchStatus.PENDING);
    assert.equal(matches[2].sides[0].score, 0);
  });
});
