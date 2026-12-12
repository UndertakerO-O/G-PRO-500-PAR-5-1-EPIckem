import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomBytes, scrypt as scryptCallback } from 'node:crypto';
import { promisify } from 'node:util';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';

const scrypt = promisify(scryptCallback);

function validateCreateInput(input: CreateUserDto) {
  if (!input || typeof input !== 'object') {
    throw new BadRequestException('Request body must be an object');
  }

  const email =
    typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const displayName =
    typeof input.displayName === 'string' ? input.displayName.trim() : '';

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new BadRequestException('email must be valid');
  }
  if (!displayName) {
    throw new BadRequestException('displayName is required');
  }
  if (
    typeof input.password !== 'string' ||
    input.password.length < 8 ||
    input.password.length > 128
  ) {
    throw new BadRequestException(
      'password must contain between 8 and 128 characters',
    );
  }

  return { email, displayName, password: input.password };
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const derivedKey = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt$${salt}$${derivedKey.toString('hex')}`;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(input: CreateUserDto) {
    const { email, displayName, password } = validateCreateInput(input);
    const passwordHash = await hashPassword(password);

    try {
      return await this.prisma.user.create({
        data: { email, displayName, passwordHash },
        select: {
          id: true,
          email: true,
          displayName: true,
          role: true,
          createdAt: true,
        },
      });
    } catch (error: unknown) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('A user with this email already exists');
      }
      throw error;
    }
  }
}
