export interface StageParticipant {
  id: string;
}

export interface GeneratedMatch {
  round: number;
  position: number;
  poolIndex: number | null;
  slots: [string | null, string | null];
  winnerRegistrationId: string | null;
}

export interface GeneratedPool {
  name: string;
  position: number;
  registrationIds: string[];
}

export interface GeneratedStage {
  pools: GeneratedPool[];
  matches: GeneratedMatch[];
}
