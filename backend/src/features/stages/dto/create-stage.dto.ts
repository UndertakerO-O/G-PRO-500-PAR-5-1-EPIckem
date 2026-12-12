import { StageFormat } from '@prisma/client';

export class CreateStageDto {
  name!: string;
  format!: StageFormat;
  position?: number;
  bestOf?: number;
  pointsWin?: number;
  pointsDraw?: number;
  pointsLoss?: number;
  poolCount?: number;
  startsAt?: string;
}
