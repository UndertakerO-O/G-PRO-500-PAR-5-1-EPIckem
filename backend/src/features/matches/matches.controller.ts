import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import { RecordResultDto } from './dto/record-result.dto';
import { MatchesService } from './matches.service';

@Controller()
export class MatchesController {
  constructor(private readonly matches: MatchesService) {}

  @Get('stages/:stageId/matches')
  findByStage(@Param('stageId') stageId: string) {
    return this.matches.findByStage(stageId);
  }

  @Patch('matches/:matchId/result')
  recordResult(
    @Param('matchId') matchId: string,
    @Body() body: RecordResultDto,
  ) {
    return this.matches.recordResult(matchId, body);
  }
}
