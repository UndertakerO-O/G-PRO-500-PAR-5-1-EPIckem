import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  MatchSideResult,
  MatchStatus,
  Prisma,
  RegistrationStatus,
  StageFormat,
  TournamentStatus,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CreateStageDto } from './dto/create-stage.dto';
import { generateRoundRobin } from './formats/round-robin.generator';
import { generateSingleElimination } from './formats/single-elimination.generator';
import { GeneratedStage } from './formats/generator.types';

function isStageFormat(value: unknown): value is StageFormat {
  return Object.values(StageFormat).includes(value as StageFormat);
}

function positiveInteger(value: number | undefined, field: string): void {
  if (value !== undefined && (!Number.isInteger(value) || value < 1)) {
    throw new BadRequestException(`${field} must be a positive integer`);
  }
}

function validateInput(input: CreateStageDto): Date | null {
  if (!input || typeof input !== 'object') {
    throw new BadRequestException('Request body must be an object');
  }
  if (typeof input.name !== 'string' || !input.name.trim()) {
    throw new BadRequestException('name is required');
  }
  if (!isStageFormat(input.format)) {
    throw new BadRequestException('format is invalid');
  }

  positiveInteger(input.position, 'position');
  positiveInteger(input.bestOf, 'bestOf');
  positiveInteger(input.poolCount, 'poolCount');

  if (
    input.bestOf !== undefined &&
    ![1, 3, 5].includes(input.bestOf)
  ) {
    throw new BadRequestException('bestOf must be 1, 3, or 5');
  }
  for (const [field, value] of [
    ['pointsWin', input.pointsWin],
    ['pointsDraw', input.pointsDraw],
    ['pointsLoss', input.pointsLoss],
  ] as const) {
    if (value !== undefined && (!Number.isInteger(value) || value < 0)) {
      throw new BadRequestException(`${field} must be a non-negative integer`);
    }
  }

  if (
    input.format === StageFormat.SINGLE_ELIMINATION &&
    input.poolCount !== undefined
  ) {
    throw new BadRequestException('poolCount is only valid for round robin');
  }
  if (input.startsAt === undefined) return null;
  if (typeof input.startsAt !== 'string') {
    throw new BadRequestException('startsAt must be a valid date');
  }

  const startsAt = new Date(input.startsAt);
  if (Number.isNaN(startsAt.getTime())) {
    throw new BadRequestException('startsAt must be a valid date');
  }
  return startsAt;
}

function orderParticipants(
  registrations: {
    id: string;
    seed: number | null;
    createdAt: Date;
  }[],
): { id: string }[] {
  return [...registrations]
    .sort((first, second) => {
      if (first.seed !== null && second.seed !== null) {
        return (
          first.seed - second.seed ||
          first.createdAt.getTime() - second.createdAt.getTime() ||
          first.id.localeCompare(second.id)
        );
      }
      if (first.seed !== null) return -1;
      if (second.seed !== null) return 1;
      return (
        first.createdAt.getTime() - second.createdAt.getTime() ||
        first.id.localeCompare(second.id)
      );
    })
    .map(({ id }) => ({ id }));
}

@Injectable()
export class StagesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(tournamentId: string, input: CreateStageDto) {
    const startsAt = validateInput(input);

    const tournament = await this.prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        stages: { select: { id: true } },
        registrations: {
          where: { status: RegistrationStatus.CONFIRMED },
          select: { id: true, seed: true, createdAt: true },
        },
      },
    });
    if (!tournament || tournament.sourceType !== 'INTERNAL') {
      throw new NotFoundException('Tournament not found');
    }
    if (
      tournament.status === TournamentStatus.COMPLETED ||
      tournament.status === TournamentStatus.ARCHIVED
    ) {
      throw new ConflictException('Cannot add a stage to a closed tournament');
    }
    if (tournament.registrations.length < 2) {
      throw new BadRequestException('At least two confirmed registrations are required');
    }

    const position = input.position ?? tournament.stages.length + 1;
    const participants = orderParticipants(tournament.registrations);
    const generated = this.generateStage(input, participants);

    try {
      return await this.prisma.$transaction((tx) =>
        this.persistStage(tx, tournamentId, input, position, startsAt, generated),
      );
    } catch (error: unknown) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('A stage already exists at this position');
      }
      throw error;
    }
  }

  private generateStage(
    input: CreateStageDto,
    participants: { id: string }[],
  ): GeneratedStage {
    if (input.format === StageFormat.SINGLE_ELIMINATION) {
      return generateSingleElimination(participants);
    }

    const poolCount = input.poolCount ?? 1;
    if (poolCount > Math.floor(participants.length / 2)) {
      throw new BadRequestException(
        'Each round-robin pool must contain at least two participants',
      );
    }
    return generateRoundRobin(participants, poolCount);
  }

  private async persistStage(
    tx: Prisma.TransactionClient,
    tournamentId: string,
    input: CreateStageDto,
    position: number,
    startsAt: Date | null,
    generated: GeneratedStage,
  ) {
    const bestOf = input.bestOf ?? 1;
    const stage = await tx.stage.create({
      data: {
        tournamentId,
        name: input.name.trim(),
        position,
        format: input.format,
        bestOf,
        pointsWin: input.pointsWin ?? 3,
        pointsDraw: input.pointsDraw ?? 1,
        pointsLoss: input.pointsLoss ?? 0,
        startsAt,
      },
    });

    const poolIds: string[] = [];
    for (const pool of generated.pools) {
      const createdPool = await tx.pool.create({
        data: {
          stageId: stage.id,
          name: pool.name,
          position: pool.position,
          standings: {
            create: pool.registrationIds.map((registrationId) => ({
              registrationId,
            })),
          },
        },
        select: { id: true },
      });
      poolIds.push(createdPool.id);
    }

    for (const match of generated.matches) {
      await this.createMatch(tx, stage.id, bestOf, poolIds, match);
    }

    return tx.stage.findUniqueOrThrow({
      where: { id: stage.id },
      include: {
        pools: {
          orderBy: { position: 'asc' },
          include: { standings: true },
        },
        matches: {
          orderBy: [{ round: 'asc' }, { position: 'asc' }],
          include: { sides: true },
        },
      },
    });
  }

  private createMatch(
    tx: Prisma.TransactionClient,
    stageId: string,
    bestOf: number,
    poolIds: string[],
    match: GeneratedStage['matches'][number],
  ) {
    const hasBye = match.winnerRegistrationId !== null;
    return tx.match.create({
      data: {
        stageId,
        poolId: match.poolIndex === null ? null : poolIds[match.poolIndex],
        round: match.round,
        position: match.position,
        bestOf,
        status: hasBye ? MatchStatus.COMPLETED : MatchStatus.PENDING,
        endedAt: hasBye ? new Date() : null,
        sides: {
          create: match.slots.map((registrationId, index) => ({
            slot: index + 1,
            registrationId,
            result:
              hasBye && registrationId === match.winnerRegistrationId
                ? MatchSideResult.WIN
                : MatchSideResult.PENDING,
          })),
        },
      },
    });
  }
}
