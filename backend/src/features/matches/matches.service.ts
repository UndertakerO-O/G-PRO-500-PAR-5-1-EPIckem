import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AuditAction,
  MatchSideResult,
  MatchStatus,
  Prisma,
  StageFormat,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { RecordResultDto } from './dto/record-result.dto';
import { ResultProgressionService } from './result-progression.service';

function getScores(input: RecordResultDto): [number, number] {
  if (!Array.isArray(input.scores) || input.scores.length !== 2) {
    throw new BadRequestException(
      'scores must contain one score for each match slot',
    );
  }

  const scores = new Map<number, number>();
  for (const item of input.scores) {
    if (!item || typeof item !== 'object') {
      throw new BadRequestException('Each score must be an object');
    }
    const { slot, score } = item;
    if (
      !Number.isInteger(slot) ||
      (slot !== 1 && slot !== 2) ||
      !Number.isInteger(score) ||
      score < 0 ||
      scores.has(slot)
    ) {
      throw new BadRequestException(
        'Each slot must have one non-negative integer score',
      );
    }
    scores.set(slot, score);
  }

  const home = scores.get(1);
  const away = scores.get(2);
  if (home === undefined || away === undefined) {
    throw new BadRequestException('Scores for slots 1 and 2 are required');
  }
  return [home, away];
}

function getSideSnapshot(
  sides: {
    slot: number;
    registrationId: string | null;
    score: number;
    result: MatchSideResult;
  }[],
) {
  return sides.map(({ slot, registrationId, score, result }) => ({
    slot,
    registrationId,
    score,
    result,
  }));
}

@Injectable()
export class MatchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly progression: ResultProgressionService,
  ) {}

  async findByStage(stageId: string) {
    const stage = await this.prisma.stage.findUnique({
      where: { id: stageId },
      select: { id: true },
    });
    if (!stage) throw new NotFoundException('Stage not found');
    return this.prisma.match.findMany({
      where: { stageId },
      orderBy: [{ round: 'asc' }, { position: 'asc' }],
      include: {
        pool: { select: { id: true, name: true, position: true } },
        sides: {
          orderBy: { slot: 'asc' },
          include: {
            registration: {
              include: {
                user: { select: { id: true, displayName: true } },
                team: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
    });
  }

  async recordResult(matchId: string, input: RecordResultDto) {
    if (!input || typeof input !== 'object') {
      throw new BadRequestException('Request body must be an object');
    }
    if (
      input.actorId !== undefined &&
      (typeof input.actorId !== 'string' || input.actorId.length === 0)
    ) {
      throw new BadRequestException('actorId must be a non-empty string');
    }
    const [homeScore, awayScore] = getScores(input);

    return this.prisma.$transaction((tx) =>
      this.saveResult(tx, matchId, input, homeScore, awayScore),
    );
  }

  private async saveResult(
    tx: Prisma.TransactionClient,
    matchId: string,
    input: RecordResultDto,
    homeScore: number,
    awayScore: number,
  ) {
    const match = await tx.match.findUnique({
      where: { id: matchId },
      include: {
        stage: { select: { tournamentId: true, format: true } },
        sides: { orderBy: { slot: 'asc' } },
      },
    });
    if (!match) throw new NotFoundException('Match not found');
    if (
      match.status === MatchStatus.CANCELLED ||
      match.status === MatchStatus.FORFEITED
    ) {
      throw new BadRequestException('Cannot record a result for this match');
    }
    if (
      match.sides.length !== 2 ||
      match.sides.some(
        (side) =>
          (side.slot !== 1 && side.slot !== 2) ||
          side.registrationId === null,
      )
    ) {
      throw new BadRequestException(
        'A result requires two registered participants',
      );
    }

    if (
      match.stage.format === StageFormat.SINGLE_ELIMINATION &&
      homeScore === awayScore
    ) {
      throw new BadRequestException(
        'Single-elimination matches cannot end in a draw',
      );
    }
    if (input.actorId !== undefined) {
      const actor = await tx.user.findUnique({
        where: { id: input.actorId },
        select: { id: true },
      });
      if (!actor) throw new NotFoundException('Audit actor not found');
    }

    const winner =
      homeScore === awayScore
        ? null
        : homeScore > awayScore
          ? match.sides[0]
          : match.sides[1];
    const wasCompleted = match.status === MatchStatus.COMPLETED;
    const before = {
      status: match.status,
      sides: getSideSnapshot(match.sides),
    };
    for (const side of match.sides) {
      const score = side.slot === 1 ? homeScore : awayScore;
      const result =
        homeScore === awayScore
          ? MatchSideResult.DRAW
          : side.id === winner?.id
            ? MatchSideResult.WIN
            : MatchSideResult.LOSS;
      await tx.matchSide.update({
        where: { id: side.id },
        data: { score, result },
      });
    }
    const updatedMatch = await tx.match.update({
      where: { id: match.id },
      data: {
        status: MatchStatus.COMPLETED,
        startedAt: match.startedAt ?? new Date(),
        endedAt: new Date(),
        version: { increment: 1 },
      },
      include: {
        sides: { orderBy: { slot: 'asc' } },
      },
    });

    if (winner?.registrationId) {
      await this.progression.advance(
        tx,
        {
          stageId: match.stageId,
          round: match.round,
          position: match.position,
          format: match.stage.format,
        },
        winner.registrationId,
      );
    }

    const after = {
      status: updatedMatch.status,
      sides: getSideSnapshot(updatedMatch.sides),
    };
    await tx.auditLog.create({
      data: {
        tournamentId: match.stage.tournamentId,
        matchId: match.id,
        actorId: input.actorId ?? null,
        action: wasCompleted
          ? AuditAction.SCORE_CORRECTED
          : AuditAction.SCORE_RECORDED,
        before: before as Prisma.InputJsonValue,
        after: after as Prisma.InputJsonValue,
      },
    });
    return updatedMatch;
  }
}
