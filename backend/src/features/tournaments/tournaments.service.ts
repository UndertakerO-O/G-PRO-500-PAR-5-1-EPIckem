import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  LocationType,
  Prisma,
  RegistrationType,
  TournamentVisibility,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CreateTournamentDto } from './dto/create-tournament.dto';
import { UpdateTournamentDto } from './dto/update-tournament.dto';

function isEnumValue<T extends Record<string, string>>(
  values: T,
  value: unknown,
): value is T[keyof T] {
  return Object.values(values).includes(value as string);
}

function parseDate(value: unknown, field: string): Date {
  if (typeof value !== 'string' || !value) {
    throw new BadRequestException(`${field} is required`);
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new BadRequestException(`${field} must be a valid date`);
  }
  return date;
}

function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function validateCreateInput(input: CreateTournamentDto) {
  if (!input || typeof input !== 'object') {
    throw new BadRequestException('Request body must be an object');
  }
  if (
    typeof input.gameId !== 'string' ||
    typeof input.createdById !== 'string' ||
    typeof input.name !== 'string' ||
    !input.name.trim()
  ) {
    throw new BadRequestException(
      'gameId, createdById and name are required',
    );
  }
  validateOptionalText(input.description, 'description');
  validateOptionalText(input.rules, 'rules');
  validateOptionalText(input.locationLabel, 'locationLabel');
  if (input.slug !== undefined && typeof input.slug !== 'string') {
    throw new BadRequestException('slug must be a string');
  }
  validateEnum(input.registrationType, RegistrationType, 'registrationType');
  validateEnum(input.locationType, LocationType, 'locationType');
  validateEnum(input.visibility, TournamentVisibility, 'visibility');

  const startsAt = parseDate(input.startsAt, 'startsAt');
  const endsAt =
    input.endsAt === undefined ? null : parseDate(input.endsAt, 'endsAt');
  validateDateRange(startsAt, endsAt);
  validateTeamSizes(
    input.registrationType,
    input.minTeamSize,
    input.maxTeamSize,
  );
  validateCapacity(input.capacity);

  const slug = slugify(input.slug || input.name).slice(0, 100);
  if (!slug) throw new BadRequestException('name must produce a valid slug');
  return { startsAt, endsAt, slug };
}

function validateUpdateInput(input: UpdateTournamentDto): void {
  if (!input || typeof input !== 'object') {
    throw new BadRequestException('Request body must be an object');
  }
  validateEnum(input.locationType, LocationType, 'locationType');
  validateEnum(input.visibility, TournamentVisibility, 'visibility');
  validateEnum(input.registrationType, RegistrationType, 'registrationType');

  for (const [field, value] of [
    ['name', input.name],
    ['description', input.description],
    ['rules', input.rules],
    ['locationLabel', input.locationLabel],
  ] as const) {
    validateOptionalText(value, field);
  }
  if (input.startsAt !== undefined && typeof input.startsAt !== 'string') {
    throw new BadRequestException('startsAt must be a valid date');
  }
  if (
    input.endsAt !== undefined &&
    input.endsAt !== null &&
    typeof input.endsAt !== 'string'
  ) {
    throw new BadRequestException('endsAt must be a valid date');
  }
  if (input.name !== undefined && !input.name.trim()) {
    throw new BadRequestException('name cannot be empty');
  }
}

function validateEnum<T extends Record<string, string>>(
  value: unknown,
  values: T,
  field: string,
): void {
  if (value !== undefined && !isEnumValue(values, value)) {
    throw new BadRequestException(`${field} is invalid`);
  }
}

function validateDateRange(startsAt: Date, endsAt: Date | null): void {
  if (endsAt && endsAt < startsAt) {
    throw new BadRequestException('endsAt must be after startsAt');
  }
}

function validateTeamSizes(
  type: RegistrationType,
  minimum: number | null | undefined,
  maximum: number | null | undefined,
): void {
  if (
    type === RegistrationType.SOLO &&
    (minimum != null || maximum != null)
  ) {
    throw new BadRequestException(
      'Team sizes are only valid for team tournaments',
    );
  }
  for (const [field, value] of [
    ['minTeamSize', minimum],
    ['maxTeamSize', maximum],
  ] as const) {
    if (value != null && (!Number.isInteger(value) || value < 1)) {
      throw new BadRequestException(`${field} must be a positive integer`);
    }
  }
  if (minimum != null && maximum != null && minimum > maximum) {
    throw new BadRequestException('minTeamSize cannot exceed maxTeamSize');
  }
}

function validateCapacity(value: number | null | undefined): void {
  if (value != null && (!Number.isInteger(value) || value < 1)) {
    throw new BadRequestException('capacity must be a positive integer');
  }
}

function validateOptionalText(value: unknown, field: string): void {
  if (value !== undefined && value !== null && typeof value !== 'string') {
    throw new BadRequestException(`${field} must be a string`);
  }
}

@Injectable()
export class TournamentsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(input: CreateTournamentDto) {
    const { startsAt, endsAt, slug } = validateCreateInput(input);

    const [game, organizer] = await Promise.all([
      this.prisma.game.findUnique({ where: { id: input.gameId } }),
      this.prisma.user.findUnique({ where: { id: input.createdById } }),
    ]);
    if (!game) throw new NotFoundException('Game not found');
    if (!organizer) throw new NotFoundException('Organizer not found');

    try {
      return await this.prisma.tournament.create({
        data: {
          gameId: input.gameId,
          createdById: input.createdById,
          name: input.name.trim(),
          slug,
          description: input.description?.trim() || null,
          rules: input.rules?.trim() || null,
          startsAt,
          endsAt,
          locationType: input.locationType ?? LocationType.ONLINE,
          locationLabel: input.locationLabel?.trim() || null,
          visibility: input.visibility ?? TournamentVisibility.PUBLIC,
          registrationType: input.registrationType,
          minTeamSize: input.minTeamSize ?? null,
          maxTeamSize: input.maxTeamSize ?? null,
          capacity: input.capacity ?? null,
        },
        include: {
          game: true,
          createdBy: { select: { id: true, displayName: true } },
        },
      });
    } catch (error: unknown) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'A tournament with this slug already exists',
        );
      }
      throw error;
    }
  }

  findAll() {
    return this.prisma.tournament.findMany({
      where: { sourceType: 'INTERNAL' },
      orderBy: [{ startsAt: 'asc' }, { createdAt: 'desc' }],
      include: {
        game: true,
        _count: { select: { registrations: true, stages: true } },
      },
    });
  }

  async findOne(id: string) {
    const tournament = await this.prisma.tournament.findFirst({
      where: { id, sourceType: 'INTERNAL' },
      include: {
        game: true,
        createdBy: { select: { id: true, displayName: true } },
        stages: { orderBy: { position: 'asc' } },
        registrations: {
          orderBy: [{ seed: 'asc' }, { createdAt: 'asc' }],
          include: {
            user: { select: { id: true, displayName: true } },
            team: { select: { id: true, name: true } },
          },
        },
      },
    });
    if (!tournament) throw new NotFoundException('Tournament not found');
    return tournament;
  }

  async update(id: string, input: UpdateTournamentDto) {
    validateUpdateInput(input);
    const current = await this.prisma.tournament.findFirst({
      where: { id, sourceType: 'INTERNAL' },
    });
    if (!current) throw new NotFoundException('Tournament not found');

    const startsAt =
      input.startsAt === undefined
        ? current.startsAt
        : parseDate(input.startsAt, 'startsAt');
    const endsAt =
      input.endsAt === undefined
        ? current.endsAt
        : input.endsAt === null
          ? null
          : parseDate(input.endsAt, 'endsAt');
    validateDateRange(startsAt, endsAt);
    const registrationType =
      input.registrationType ?? current.registrationType;
    validateTeamSizes(
      registrationType,
      input.minTeamSize === undefined ? current.minTeamSize : input.minTeamSize,
      input.maxTeamSize === undefined ? current.maxTeamSize : input.maxTeamSize,
    );
    validateCapacity(
      input.capacity === undefined ? current.capacity : input.capacity,
    );

    return this.prisma.tournament.update({
      where: { id },
      data: {
        ...(input.name !== undefined && { name: input.name.trim() }),
        ...(input.description !== undefined && {
          description: input.description?.trim() || null,
        }),
        ...(input.rules !== undefined && { rules: input.rules?.trim() || null }),
        ...(input.startsAt !== undefined && { startsAt }),
        ...(input.endsAt !== undefined && { endsAt }),
        ...(input.locationType !== undefined && {
          locationType: input.locationType,
        }),
        ...(input.locationLabel !== undefined && {
          locationLabel: input.locationLabel?.trim() || null,
        }),
        ...(input.visibility !== undefined && { visibility: input.visibility }),
        ...(input.registrationType !== undefined && {
          registrationType: input.registrationType,
        }),
        ...(input.minTeamSize !== undefined && {
          minTeamSize: input.minTeamSize,
        }),
        ...(input.maxTeamSize !== undefined && {
          maxTeamSize: input.maxTeamSize,
        }),
        ...(input.capacity !== undefined && { capacity: input.capacity }),
      },
      include: { game: true },
    });
  }

}
