import { Body, Controller, Param, Post } from '@nestjs/common';
import { CreateRegistrationDto } from './dto/create-registration.dto';
import { RegistrationsService } from './registrations.service';

@Controller('tournaments/:tournamentId/registrations')
export class RegistrationsController {
  constructor(private readonly registrations: RegistrationsService) {}

  @Post()
  create(
    @Param('tournamentId') tournamentId: string,
    @Body() body: CreateRegistrationDto,
  ) {
    return this.registrations.create(tournamentId, body);
  }
}
