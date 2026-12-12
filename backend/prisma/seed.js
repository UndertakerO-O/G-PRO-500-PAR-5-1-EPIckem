const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const demoPlayers = (tournamentKey) =>
  Array.from({ length: 4 }, (_, index) => ({
    email: `demo-${tournamentKey}-player-${index + 1}@epickem.local`,
    displayName: `${tournamentKey} Player ${index + 1}`,
  }));

async function seedDemoTournament(tx, { slug, name, format, players, game, admin }) {
  const tournament = await tx.tournament.create({
    data: {
      gameId: game.id,
      createdById: admin.id,
      name,
      slug,
      startsAt: new Date('2026-12-01T10:00:00.000Z'),
      registrationType: 'SOLO',
      status: 'LIVE',
    },
  });

  const registrations = [];
  for (const [index, player] of players.entries()) {
    const user = await tx.user.upsert({
      where: { email: player.email },
      update: {},
      create: {
        ...player,
        passwordHash: 'demo-account-no-login',
      },
    });
    registrations.push(
      await tx.registration.create({
        data: {
          tournamentId: tournament.id,
          userId: user.id,
          seed: index + 1,
          status: 'CONFIRMED',
        },
      }),
    );
  }

  const stage = await tx.stage.create({
    data: {
      tournamentId: tournament.id,
      name: format === 'SINGLE_ELIMINATION' ? 'Single elimination' : 'Group stage',
      position: 1,
      format,
    },
  });

  let poolId = null;
  if (format === 'ROUND_ROBIN') {
    const pool = await tx.pool.create({
      data: {
        stageId: stage.id,
        name: 'Pool A',
        position: 1,
        standings: {
          create: registrations.map(({ id }) => ({ registrationId: id })),
        },
      },
    });
    poolId = pool.id;
  }

  const matches = format === 'SINGLE_ELIMINATION'
    ? [
        { round: 1, position: 1, slots: [0, 3] },
        { round: 1, position: 2, slots: [1, 2] },
        { round: 2, position: 1, slots: [null, null] },
      ]
    : [
        { round: 1, position: 1, slots: [0, 3] },
        { round: 1, position: 2, slots: [1, 2] },
        { round: 2, position: 1, slots: [0, 2] },
        { round: 2, position: 2, slots: [3, 1] },
        { round: 3, position: 1, slots: [0, 1] },
        { round: 3, position: 2, slots: [2, 3] },
      ];

  for (const match of matches) {
    await tx.match.create({
      data: {
        stageId: stage.id,
        poolId,
        round: match.round,
        position: match.position,
        status: 'PENDING',
        sides: {
          create: match.slots.map((participantIndex, sideIndex) => ({
            slot: sideIndex + 1,
            registrationId:
              participantIndex === null ? null : registrations[participantIndex].id,
          })),
        },
      },
    });
  }
}

async function main() {
  await prisma.$transaction(async (tx) => {
    const existingDemo = await tx.tournament.findFirst({
      where: {
        slug: { in: ['demo-single-elimination', 'demo-round-robin'] },
      },
      select: { id: true },
    });
    if (existingDemo) return;

    const admin = await tx.user.upsert({
      where: { email: 'demo-admin@epickem.local' },
      update: {},
      create: {
        email: 'demo-admin@epickem.local',
        displayName: 'EPIckem Demo Admin',
        passwordHash: 'demo-account-no-login',
        role: 'ADMIN',
      },
    });
    const game = await tx.game.upsert({
      where: { name: 'Rocket League' },
      update: {},
      create: {
        name: 'Rocket League',
        description: 'Sample game used by the EPIckem demo tournaments.',
      },
    });

    await seedDemoTournament(tx, {
      slug: 'demo-single-elimination',
      name: 'EPIckem Demo Cup — Single Elimination',
      format: 'SINGLE_ELIMINATION',
      players: demoPlayers('elimination'),
      game,
      admin,
    });
    await seedDemoTournament(tx, {
      slug: 'demo-round-robin',
      name: 'EPIckem Demo Cup — Round Robin',
      format: 'ROUND_ROBIN',
      players: demoPlayers('round-robin'),
      game,
      admin,
    });
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
