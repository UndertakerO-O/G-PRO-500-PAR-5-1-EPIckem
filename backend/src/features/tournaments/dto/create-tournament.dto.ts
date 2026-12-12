import {
  LocationType,
  RegistrationType,
  TournamentVisibility,
} from '@prisma/client';

export class CreateTournamentDto {
  gameId!: string;
  createdById!: string;
  name!: string;
  slug?: string;
  description?: string;
  rules?: string;
  startsAt!: string;
  endsAt?: string;
  locationType?: LocationType;
  locationLabel?: string;
  visibility?: TournamentVisibility;
  registrationType!: RegistrationType;
  minTeamSize?: number;
  maxTeamSize?: number;
  capacity?: number;
}
