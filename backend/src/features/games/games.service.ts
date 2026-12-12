import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CreateGameDto } from './dto/create-game.dto';

@Injectable()
export class GamesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(input: CreateGameDto) {
    if (!input || typeof input !== 'object') {
      throw new BadRequestException('Request body must be an object');
    }
    if (typeof input.name !== 'string' || !input.name.trim()) {
      throw new BadRequestException('name is required');
    }
    if (
      input.description !== undefined &&
      typeof input.description !== 'string'
    ) {
      throw new BadRequestException('description must be a string');
    }

    try {
      return await this.prisma.game.create({
        data: {
          name: input.name.trim(),
          description: input.description?.trim() || null,
        },
      });
    } catch (error: unknown) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('A game with this name already exists');
      }
      throw error;
    }
  }

  findAll() {
    return this.prisma.game.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { tournaments: true } } },
    });
  }
}
