import { Module } from '@nestjs/common';
import { RegistrationsModule } from '../registrations/registrations.module';
import { StagesModule } from '../stages/stages.module';
import { TournamentsController } from './tournaments.controller';
import { TournamentsService } from './tournaments.service';

@Module({
  imports: [RegistrationsModule, StagesModule],
  controllers: [TournamentsController],
  providers: [TournamentsService],
})
export class TournamentsModule {}
