import { Injectable, NotFoundException } from '@nestjs/common';
import { MatchStatus, Prisma, StageFormat } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';

interface StandingTotals {
  registrationId: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  scoreDifference: number;
  name: string;
}

interface PoolData {
  id: string;
  name: string;
  standings: {
    registrationId: string;
    registration: {
      user: { displayName: string } | null;
      team: { name: string } | null;
    };
  }[];
  matches: {
    sides: { registrationId: string | null; score: number }[];
  }[];
}

interface RankedStanding extends StandingTotals {
  rank: number;
}

interface PoolStandings {
  poolId: string;
  name: string;
  standings: RankedStanding[];
}

function calculatePoolStandings(
  pool: PoolData,
  points: { win: number; draw: number; loss: number },
): PoolStandings {
  const totals = new Map<string, StandingTotals>();
  for (const { registrationId, registration } of pool.standings) {
    totals.set(registrationId, {
      registrationId,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      points: 0,
      scoreDifference: 0,
      name:
        registration.user?.displayName ??
        registration.team?.name ??
        registrationId,
    });
  }

  for (const match of pool.matches) {
    if (match.sides.length !== 2) continue;
    const [first, second] = match.sides;
    if (
      !first.registrationId ||
      !second.registrationId ||
      first.registrationId === second.registrationId
    ) {
      continue;
    }

    const firstStanding = totals.get(first.registrationId);
    const secondStanding = totals.get(second.registrationId);
    if (!firstStanding || !secondStanding) continue;

    firstStanding.played += 1;
    secondStanding.played += 1;
    firstStanding.scoreDifference += first.score - second.score;
    secondStanding.scoreDifference += second.score - first.score;

    if (first.score > second.score) {
      firstStanding.wins += 1;
      secondStanding.losses += 1;
      firstStanding.points += points.win;
      secondStanding.points += points.loss;
    } else if (first.score < second.score) {
      secondStanding.wins += 1;
      firstStanding.losses += 1;
      secondStanding.points += points.win;
      firstStanding.points += points.loss;
    } else {
      firstStanding.draws += 1;
      secondStanding.draws += 1;
      firstStanding.points += points.draw;
      secondStanding.points += points.draw;
    }
  }

  const ranked = [...totals.values()]
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.wins - a.wins ||
        b.scoreDifference - a.scoreDifference ||
        a.name.localeCompare(b.name) ||
        a.registrationId.localeCompare(b.registrationId),
    )
    .map((standing, index) => ({ ...standing, rank: index + 1 }));

  return { poolId: pool.id, name: pool.name, standings: ranked };
}

async function savePoolStandings(
  tx: Prisma.TransactionClient,
  poolId: string,
  standings: RankedStanding[],
): Promise<void> {
  await tx.poolStanding.deleteMany({ where: { poolId } });
  if (standings.length === 0) return;

  await tx.poolStanding.createMany({
    data: standings.map(
      ({ registrationId, played, wins, draws, losses, points, rank }) => ({
        poolId,
        registrationId,
        played,
        wins,
        draws,
        losses,
        points,
        rank,
      }),
    ),
  });
}

@Injectable()
export class StandingsService {
  constructor(private readonly prisma: PrismaService) {}

  async findByStage(stageId: string) {
    const stage = await this.prisma.stage.findUnique({
      where: { id: stageId },
      include: {
        pools: {
          orderBy: { position: 'asc' },
          include: {
            standings: {
              include: {
                registration: {
                  include: {
                    user: { select: { id: true, displayName: true } },
                    team: { select: { id: true, name: true } },
                  },
                },
              },
            },
            matches: {
              where: { status: MatchStatus.COMPLETED },
              include: { sides: { orderBy: { slot: 'asc' } } },
            },
          },
        },
      },
    });
    if (!stage) throw new NotFoundException('Stage not found');
    if (stage.format !== StageFormat.ROUND_ROBIN) {
      return [];
    }

    return this.prisma.$transaction(async (tx) => {
      const response: PoolStandings[] = [];
      for (const pool of stage.pools) {
        const standings = calculatePoolStandings(pool, {
          win: stage.pointsWin,
          draw: stage.pointsDraw,
          loss: stage.pointsLoss,
        });
        await savePoolStandings(tx, pool.id, standings.standings);
        response.push(standings);
      }
      return response;
    });
  }
}
