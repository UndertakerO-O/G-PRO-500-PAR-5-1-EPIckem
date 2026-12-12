import {
  LocationType,
  RegistrationType,
  TournamentVisibility,
} from '@prisma/client';

export class UpdateTournamentDto {
  name?: string;
  description?: string | null;
  rules?: string | null;
  startsAt?: string;
  endsAt?: string | null;
  locationType?: LocationType;
  locationLabel?: string | null;
  visibility?: TournamentVisibility;
  registrationType?: RegistrationType;
  minTeamSize?: number | null;
  maxTeamSize?: number | null;
  capacity?: number | null;
}
