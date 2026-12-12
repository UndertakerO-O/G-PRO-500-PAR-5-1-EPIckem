import { Controller, Get, Param } from '@nestjs/common';
import { StandingsService } from './standings.service';

@Controller('stages/:stageId/standings')
export class StandingsController {
  constructor(private readonly standings: StandingsService) {}

  @Get()
  findByStage(@Param('stageId') stageId: string) {
    return this.standings.findByStage(stageId);
  }
}
