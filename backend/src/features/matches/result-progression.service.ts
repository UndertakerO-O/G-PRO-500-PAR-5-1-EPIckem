import { ConflictException, Injectable } from '@nestjs/common';
import {
  MatchSideResult,
  MatchStatus,
  Prisma,
  StageFormat,
} from '@prisma/client';

@Injectable()
export class ResultProgressionService {
  async advance(
    tx: Prisma.TransactionClient,
    match: {
      stageId: string;
      round: number;
      position: number;
      format: StageFormat;
    },
    winnerRegistrationId: string | null,
  ): Promise<void> {
    if (match.format !== StageFormat.SINGLE_ELIMINATION) return;

    const nextMatch = await tx.match.findFirst({
      where: {
        stageId: match.stageId,
        round: match.round + 1,
        position: Math.ceil(match.position / 2),
      },
      include: { sides: true },
    });
    if (!nextMatch) return;

    const slot = match.position % 2 === 1 ? 1 : 2;
    const targetSide = nextMatch.sides.find((side) => side.slot === slot);
    if (!targetSide) {
      throw new ConflictException('Next bracket slot is missing');
    }
    if (targetSide.registrationId === winnerRegistrationId) return;

    // The participant change invalidates this match's result and every
    // downstream result that depended on its former winner.
    await this.advance(
      tx,
      {
        stageId: nextMatch.stageId,
        round: nextMatch.round,
        position: nextMatch.position,
        format: match.format,
      },
      null,
    );

    await tx.matchSide.update({
      where: { id: targetSide.id },
      data: {
        registrationId: winnerRegistrationId,
        score: 0,
        result: MatchSideResult.PENDING,
      },
    });
    const hasTwoParticipants = nextMatch.sides.every(
      (side) =>
        side.slot === slot
          ? winnerRegistrationId !== null
          : side.registrationId !== null,
    );
    await tx.match.update({
      where: { id: nextMatch.id },
      data: {
        status: hasTwoParticipants ? MatchStatus.READY : MatchStatus.PENDING,
        startedAt: null,
        endedAt: null,
        version: { increment: 1 },
      },
    });
    await tx.matchSide.updateMany({
      where: { matchId: nextMatch.id, id: { not: targetSide.id } },
      data: { score: 0, result: MatchSideResult.PENDING },
    });
  }
}
