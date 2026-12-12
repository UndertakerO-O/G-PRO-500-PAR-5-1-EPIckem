import { Body, Controller, Param, Post } from '@nestjs/common';
import { CreateStageDto } from './dto/create-stage.dto';
import { StagesService } from './stages.service';

@Controller('tournaments/:tournamentId/stages')
export class StagesController {
  constructor(private readonly stages: StagesService) {}

  @Post()
  create(
    @Param('tournamentId') tournamentId: string,
    @Body() body: CreateStageDto,
  ) {
    return this.stages.create(tournamentId, body);
  }
}
