import { Module } from '@nestjs/common';
import { HealthModule } from './health/health.module';
import { PrismaModule } from '../database/prisma/prisma.module';
import { GamesModule } from '../features/games/games.module';
import { MatchesModule } from '../features/matches/matches.module';
import { RegistrationsModule } from '../features/registrations/registrations.module';
import { StagesModule } from '../features/stages/stages.module';
import { StandingsModule } from '../features/standings/standings.module';
import { TournamentsModule } from '../features/tournaments/tournaments.module';
import { UsersModule } from '../features/users/users.module';

@Module({
  imports: [
    PrismaModule,
    HealthModule,
    GamesModule,
    TournamentsModule,
    RegistrationsModule,
    StagesModule,
    MatchesModule,
    StandingsModule,
    UsersModule,
  ],
})
export class AppModule {}
