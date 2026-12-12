import { Module } from '@nestjs/common';
import { MatchesController } from './matches.controller';
import { MatchesService } from './matches.service';
import { ResultProgressionService } from './result-progression.service';

@Module({
  controllers: [MatchesController],
  providers: [MatchesService, ResultProgressionService],
})
export class MatchesModule {}
