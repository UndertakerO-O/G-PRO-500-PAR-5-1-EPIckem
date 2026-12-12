export class MatchScoreDto {
  slot!: number;
  score!: number;
}

export class RecordResultDto {
  scores!: MatchScoreDto[];
  actorId?: string;
}
