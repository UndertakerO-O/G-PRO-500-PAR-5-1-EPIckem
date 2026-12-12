import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { CreateTournamentDto } from './dto/create-tournament.dto';
import { UpdateTournamentDto } from './dto/update-tournament.dto';
import { TournamentsService } from './tournaments.service';

@Controller('tournaments')
export class TournamentsController {
  constructor(private readonly tournaments: TournamentsService) {}

  @Post()
  create(@Body() body: CreateTournamentDto) {
    return this.tournaments.create(body);
  }

  @Get()
  findAll() {
    return this.tournaments.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.tournaments.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() body: UpdateTournamentDto) {
    return this.tournaments.update(id, body);
  }
}
