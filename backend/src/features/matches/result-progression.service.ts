import { ConflictException, Injectable } from '@nestjs/common';
import { MatchStatus, Prisma, StageFormat } from '@prisma/client';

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
    winnerRegistrationId: string,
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
    if (
      nextMatch.status === MatchStatus.COMPLETED &&
      targetSide.registrationId !== winnerRegistrationId
    ) {
      throw new ConflictException(
        'Cannot change the winner after the next match has completed',
      );
    }
    if (
      nextMatch.status === MatchStatus.LIVE &&
      targetSide.registrationId !== winnerRegistrationId
    ) {
      throw new ConflictException(
        'Cannot change the winner after the next match has started',
      );
    }
    if (targetSide.registrationId === winnerRegistrationId) return;

    await tx.matchSide.update({
      where: { id: targetSide.id },
      data: { registrationId: winnerRegistrationId },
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
        version: { increment: 1 },
      },
    });
  }
}
