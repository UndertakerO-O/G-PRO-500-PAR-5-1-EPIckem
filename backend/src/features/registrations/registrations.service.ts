import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  RegistrationStatus,
  RegistrationType,
  TournamentStatus,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CreateRegistrationDto } from './dto/create-registration.dto';

function getParticipantId(value: unknown, field: string): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string' || !value.trim()) {
    throw new BadRequestException(`${field} must be a non-empty string`);
  }
  return value.trim();
}

@Injectable()
export class RegistrationsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(tournamentId: string, input: CreateRegistrationDto) {
    if (!input || typeof input !== 'object') {
      throw new BadRequestException('Request body must be an object');
    }
    const userId = getParticipantId(input.userId, 'userId');
    const teamId = getParticipantId(input.teamId, 'teamId');
    if (Boolean(userId) === Boolean(teamId)) {
      throw new BadRequestException('Provide exactly one of userId or teamId');
    }
    if (
      input.seed !== undefined &&
      (!Number.isInteger(input.seed) || input.seed < 1)
    ) {
      throw new BadRequestException('seed must be a positive integer');
    }

    try {
      return await this.prisma.$transaction(
        (tx) => this.register(tx, tournamentId, userId, teamId, input.seed),
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error: unknown) {
      this.handleRegistrationError(error);
    }
  }

  private async register(
    tx: Prisma.TransactionClient,
    tournamentId: string,
    userId: string | undefined,
    teamId: string | undefined,
    seed: number | undefined,
  ) {
    const tournament = await tx.tournament.findUnique({
      where: { id: tournamentId },
      include: { _count: { select: { stages: true } } },
    });
    if (!tournament || tournament.sourceType !== 'INTERNAL') {
      throw new NotFoundException('Tournament not found');
    }

    this.assertRegistrationOpen(tournament);
    await this.assertCapacityAvailable(tx, tournamentId, tournament.capacity);
    await this.assertParticipantAllowed(tx, tournament, userId, teamId);

    return tx.registration.create({
      data: {
        tournamentId,
        userId: userId ?? null,
        teamId: teamId ?? null,
        seed,
        status: RegistrationStatus.CONFIRMED,
      },
      include: {
        user: { select: { id: true, displayName: true } },
        team: { select: { id: true, name: true } },
      },
    });
  }

  private assertRegistrationOpen(
    tournament: {
      status: TournamentStatus;
      startsAt: Date;
      _count: { stages: number };
    },
  ): void {
    const closedStatuses: TournamentStatus[] = [
      TournamentStatus.REGISTRATION_CLOSED,
      TournamentStatus.LIVE,
      TournamentStatus.COMPLETED,
      TournamentStatus.ARCHIVED,
    ];
    if (closedStatuses.includes(tournament.status) || tournament.startsAt <= new Date()) {
      throw new ConflictException('Registration is closed');
    }
    if (tournament._count.stages > 0) {
      throw new ConflictException('Registration is closed after stage generation');
    }
  }

  private async assertCapacityAvailable(
    tx: Prisma.TransactionClient,
    tournamentId: string,
    capacity: number | null,
  ): Promise<void> {
    if (capacity === null) return;

    const confirmedCount = await tx.registration.count({
      where: { tournamentId, status: RegistrationStatus.CONFIRMED },
    });
    if (confirmedCount >= capacity) {
      throw new ConflictException('Tournament capacity has been reached');
    }
  }

  private async assertParticipantAllowed(
    tx: Prisma.TransactionClient,
    tournament: {
      registrationType: RegistrationType;
      minTeamSize: number | null;
      maxTeamSize: number | null;
    },
    userId: string | undefined,
    teamId: string | undefined,
  ): Promise<void> {
    if (
      (tournament.registrationType === RegistrationType.SOLO && !userId) ||
      (tournament.registrationType === RegistrationType.TEAM && !teamId)
    ) {
      throw new BadRequestException(
        `This tournament only accepts ${tournament.registrationType.toLowerCase()} registrations`,
      );
    }

    if (userId) {
      const user = await tx.user.findUnique({ where: { id: userId } });
      if (!user) throw new NotFoundException('User not found');
      return;
    }
    if (!teamId) throw new BadRequestException('A participant ID is required');

    const team = await tx.team.findUnique({
      where: { id: teamId },
      include: { _count: { select: { members: true } } },
    });
    if (!team) throw new NotFoundException('Team not found');
    if (
      (tournament.minTeamSize !== null &&
        team._count.members < tournament.minTeamSize) ||
      (tournament.maxTeamSize !== null &&
        team._count.members > tournament.maxTeamSize)
    ) {
      throw new BadRequestException('Team size is outside tournament limits');
    }
  }

  private handleRegistrationError(error: unknown): never {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
      throw error;
    }
    if (error.code === 'P2002') {
      throw new ConflictException('This participant is already registered');
    }
    if (error.code === 'P2034') {
      throw new ConflictException('Registration could not be completed; retry');
    }
    throw error;
  }
}
