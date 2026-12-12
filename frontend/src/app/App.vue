<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';

type Side = {
  slot: number;
  score: number;
  registration?: {
    user?: { displayName: string } | null;
    team?: { name: string } | null;
  } | null;
};
type Match = {
  id: string;
  round: number;
  position: number;
  status: string;
  scheduledAt?: string | null;
  sides: Side[];
};
type Standing = {
  registrationId: string;
  name: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  rank: number;
};
type Pool = { poolId: string; name: string; standings: Standing[] };
type Stage = { id: string; name: string; format: string; position: number };
type Tournament = {
  id: string;
  name: string;
  slug?: string;
  description?: string | null;
  startsAt: string;
  status: string;
  game?: { name: string };
  _count?: { registrations: number; stages: number };
  stages?: Stage[];
  registrations?: { id: string; user?: { displayName: string } | null; team?: { name: string } | null }[];
};

const apiBase = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') ??
  (import.meta.env.DEV ? 'http://localhost:3000' : '');
const tournaments = ref<Tournament[]>([]);
const selectedId = ref('');
const matchesByStage = ref<Record<string, Match[]>>({});
const standingsByStage = ref<Record<string, Pool[]>>({});
const loading = ref(true);
const apiUnavailable = ref(false);
const selectedTab = ref<'matches' | 'participants'>('matches');

const demoTournaments: Tournament[] = [
  {
    id: 'demo-single', name: 'EPIckem Demo Cup — Single Elimination',
    description: 'A quick look at the knockout tournament format.',
    startsAt: '2026-12-01T10:00:00.000Z', status: 'LIVE', game: { name: 'Rocket League' },
    _count: { registrations: 4, stages: 1 }, stages: [{ id: 'demo-single-stage', name: 'Single elimination', format: 'SINGLE_ELIMINATION', position: 1 }],
    registrations: ['Alex Morgan', 'Sam Lee', 'Jordan Kim', 'Taylor Reed'].map((displayName, index) => ({ id: `single-player-${index}`, user: { displayName } })),
  },
  {
    id: 'demo-groups', name: 'EPIckem Demo Cup — Round Robin',
    description: 'Four players meet in a round robin group.',
    startsAt: '2026-12-02T10:00:00.000Z', status: 'LIVE', game: { name: 'Rocket League' },
    _count: { registrations: 4, stages: 1 }, stages: [{ id: 'demo-groups-stage', name: 'Group stage', format: 'ROUND_ROBIN', position: 1 }],
    registrations: ['Casey Park', 'Riley Chen', 'Jamie Fox', 'Avery Quinn'].map((displayName, index) => ({ id: `groups-player-${index}`, user: { displayName } })),
  },
];

function demoMatches(tournament: Tournament): Match[] {
  const players = tournament.registrations ?? [];
  const makeSide = (index: number, score = 0): Side => ({
    slot: index % 2 + 1,
    score,
    registration: players[index] ? { user: players[index].user } : null,
  });
  if (tournament.id === 'demo-single') {
    return [
      { id: 's1', round: 1, position: 1, status: 'COMPLETED', sides: [makeSide(0, 3), makeSide(3, 1)] },
      { id: 's2', round: 1, position: 2, status: 'READY', sides: [makeSide(1), makeSide(2)] },
      { id: 's3', round: 2, position: 1, status: 'PENDING', sides: [makeSide(0), { slot: 2, score: 0 }] },
    ];
  }
  return [
    { id: 'g1', round: 1, position: 1, status: 'COMPLETED', sides: [makeSide(0, 2), makeSide(3, 0)] },
    { id: 'g2', round: 1, position: 2, status: 'READY', sides: [makeSide(1), makeSide(2)] },
    { id: 'g3', round: 2, position: 1, status: 'PENDING', sides: [makeSide(0), makeSide(2)] },
    { id: 'g4', round: 2, position: 2, status: 'PENDING', sides: [makeSide(3), makeSide(1)] },
  ];
}

const selectedTournament = computed(() => tournaments.value.find(({ id }) => id === selectedId.value) ?? null);
const selectedStages = computed(() => selectedTournament.value?.stages ?? []);
const selectedMatches = computed(() => selectedStages.value.flatMap((stage) => matchesByStage.value[stage.id] ?? []));
const selectedPools = computed(() => selectedStages.value.flatMap((stage) => standingsByStage.value[stage.id] ?? []));
const participants = computed(() => selectedTournament.value?.registrations ?? []);
const completedMatches = computed(() => selectedMatches.value.filter(({ status }) => status === 'COMPLETED').length);

function participantName(side?: Side): string {
  return side?.registration?.user?.displayName ?? side?.registration?.team?.name ?? 'To be determined';
}

function statusLabel(status: string): string {
  return ({ LIVE: 'Live', READY: 'Ready', PENDING: 'Upcoming', COMPLETED: 'Completed', DRAFT: 'Draft', REGISTRATION_OPEN: 'Registration open' } as Record<string, string>)[status] ?? status.replaceAll('_', ' ').toLowerCase();
}

async function loadTournamentData(tournament: Tournament): Promise<void> {
  const stages = tournament.stages ?? [];
  const data = await Promise.all(stages.map(async (stage) => {
    const [matchesResponse, standingsResponse] = await Promise.all([
      fetch(`${apiBase}/stages/${stage.id}/matches`),
      fetch(`${apiBase}/stages/${stage.id}/standings`),
    ]);
    if (!matchesResponse.ok) throw new Error('Could not load matches');
    return {
      stageId: stage.id,
      matches: await matchesResponse.json() as Match[],
      standings: standingsResponse.ok ? await standingsResponse.json() as Pool[] : [],
    };
  }));
  for (const stageData of data) {
    matchesByStage.value[stageData.stageId] = stageData.matches;
    standingsByStage.value[stageData.stageId] = stageData.standings;
  }
}

async function selectTournament(tournament: Tournament): Promise<void> {
  selectedId.value = tournament.id;
  selectedTab.value = 'matches';
  if (apiUnavailable.value || !apiBase) return;
  try {
    const response = await fetch(`${apiBase}/tournaments/${tournament.id}`);
    if (!response.ok) throw new Error('Could not load tournament');
    const fullTournament = await response.json() as Tournament;
    const index = tournaments.value.findIndex(({ id }) => id === tournament.id);
    tournaments.value[index] = fullTournament;
    await loadTournamentData(fullTournament);
  } catch {
    apiUnavailable.value = true;
    tournaments.value = demoTournaments;
    selectedId.value = demoTournaments[0].id;
    matchesByStage.value = Object.fromEntries(demoTournaments.map((item) => [item.stages![0].id, demoMatches(item)]));
  }
}

onMounted(async () => {
  if (!apiBase) {
    apiUnavailable.value = true;
    tournaments.value = demoTournaments;
    matchesByStage.value = Object.fromEntries(demoTournaments.map((item) => [item.stages![0].id, demoMatches(item)]));
    selectedId.value = demoTournaments[0].id;
    loading.value = false;
    return;
  }
  try {
    const response = await fetch(`${apiBase}/tournaments`);
    if (!response.ok) throw new Error('Could not load tournaments');
    tournaments.value = await response.json() as Tournament[];
    if (tournaments.value.length) await selectTournament(tournaments.value[0]);
    else {
      tournaments.value = demoTournaments;
      apiUnavailable.value = true;
      matchesByStage.value = Object.fromEntries(demoTournaments.map((item) => [item.stages![0].id, demoMatches(item)]));
      selectedId.value = demoTournaments[0].id;
    }
  } catch {
    apiUnavailable.value = true;
    tournaments.value = demoTournaments;
    matchesByStage.value = Object.fromEntries(demoTournaments.map((item) => [item.stages![0].id, demoMatches(item)]));
    selectedId.value = demoTournaments[0].id;
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div class="app-shell">
    <header class="topbar">
      <a class="brand" href="#top" aria-label="EPIckem home"><span class="brand-mark">E</span><span>EPI<span>ckem</span></span></a>
      <nav aria-label="Main navigation"><a class="active" href="#tournaments">Tournaments</a><a href="#about">How it works</a></nav>
      <a class="top-cta" href="#tournaments">Explore events <span>↗</span></a>
    </header>

    <main id="top">
      <section class="hero">
        <div class="hero-copy">
          <div class="eyebrow"><span class="live-dot"></span> COMMUNITY TOURNAMENTS, ALL IN ONE PLACE</div>
          <h1>Play the bracket.<br /><span>Feel every round.</span></h1>
          <p>Follow the action, track every match, and see who rises to the top.</p>
          <a class="primary-button" href="#tournaments">Explore tournaments <span>↓</span></a>
          <div class="hero-note"><span class="note-icon">✳</span> Built for players. Made for the crowd.</div>
        </div>
        <div class="hero-art" aria-label="Tournament bracket illustration">
          <div class="art-orbit orbit-one"></div><div class="art-orbit orbit-two"></div>
          <div class="art-label label-top">ROUND 01 <span>● LIVE</span></div>
          <div class="bracket-card card-a"><i class="team-dot purple"></i><span>Comets</span><b>3</b></div>
          <div class="bracket-card card-b"><i class="team-dot orange"></i><span>Orbit FC</span><b>1</b></div>
          <div class="bracket-card card-c"><i class="team-dot mint"></i><span>Night Shift</span><b>—</b></div>
          <div class="bracket-card card-d"><i class="team-dot blue"></i><span>Side Quest</span><b>—</b></div>
          <div class="bracket-line line-one"></div><div class="bracket-line line-two"></div><div class="bracket-line line-three"></div>
          <div class="final-card"><span>FINAL</span><div>✦</div><small>UP NEXT</small></div>
          <div class="art-label label-bottom">ONE MORE WIN <span>TO THE FINAL</span></div>
          <div class="spark spark-one">✳</div><div class="spark spark-two">✦</div>
        </div>
        <div class="hero-stats"><div><strong>{{ tournaments.length.toString().padStart(2, '0') }}</strong><span>FEATURED EVENTS</span></div><i></i><div><strong>{{ tournaments.reduce((sum, item) => sum + (item._count?.registrations ?? item.registrations?.length ?? 0), 0).toString().padStart(2, '0') }}</strong><span>PLAYERS IN ACTION</span></div><i></i><div><strong>01</strong><span>PLACE TO FOLLOW IT ALL</span></div></div>
      </section>

      <section id="tournaments" class="tournament-section">
        <div class="section-heading"><div><div class="eyebrow dark-eyebrow">THE COMPETITION</div><h2>Pick your next <span>watch party.</span></h2></div><span class="event-count">{{ tournaments.length }} EVENTS <b>↘</b></span></div>
        <div v-if="apiUnavailable" class="demo-banner"><span>✦</span> DEMO PREVIEW <small>Showing sample tournaments. Connect the API to load live events.</small></div>
        <div v-if="loading" class="loading-state">Loading tournaments…</div>
        <div v-else class="content-grid">
          <aside class="event-list" aria-label="Tournament list">
            <button v-for="(tournament, index) in tournaments" :key="tournament.id" class="event-card" :class="{ selected: selectedId === tournament.id }" @click="selectTournament(tournament)">
              <span class="event-number">0{{ index + 1 }}</span><div class="event-info"><span class="event-game">{{ tournament.game?.name ?? 'Community event' }} <i>·</i> {{ tournament.stages?.[0]?.format === 'ROUND_ROBIN' ? 'GROUPS' : 'KNOCKOUT' }}</span><strong>{{ tournament.name }}</strong><small>{{ tournament._count?.registrations ?? tournament.registrations?.length ?? 0 }} players <i>·</i> {{ new Date(tournament.startsAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) }}</small></div><span class="event-arrow">↗</span>
            </button>
            <div class="aside-tip"><span>✳</span><p><strong>Every match matters.</strong><br />Keep up with the schedule, scores and standings as the tournament unfolds.</p></div>
          </aside>

          <section v-if="selectedTournament" class="tournament-detail" aria-live="polite">
            <div class="detail-top"><div><div class="detail-kicker"><span class="live-dot"></span> {{ statusLabel(selectedTournament.status).toUpperCase() }} <i>·</i> {{ selectedTournament.game?.name ?? 'TOURNAMENT' }}</div><h3>{{ selectedTournament.name }}</h3><p>{{ selectedTournament.description ?? 'Follow the tournament, match by match.' }}</p></div><div class="detail-icon">✦</div></div>
            <div class="detail-meta"><div><span>FORMAT</span><strong>{{ selectedStages.map((stage) => stage.format.replaceAll('_', ' ')).join(' + ') || 'TOURNAMENT' }}</strong></div><div><span>PLAYERS</span><strong>{{ selectedTournament._count?.registrations ?? participants.length }}</strong></div><div><span>COMPLETED</span><strong>{{ completedMatches }} / {{ selectedMatches.length }}</strong></div></div>
            <div class="detail-tabs"><button :class="{ current: selectedTab === 'matches' }" @click="selectedTab = 'matches'">Matches <span>{{ selectedMatches.length }}</span></button><button :class="{ current: selectedTab === 'participants' }" @click="selectedTab = 'participants'">Players <span>{{ participants.length }}</span></button></div>
            <div v-if="selectedTab === 'matches'" class="match-content">
              <div v-if="selectedMatches.length" v-for="stage in selectedStages" :key="stage.id" class="stage-block"><div class="stage-title"><span>{{ stage.name }}</span><small>{{ stage.format.replaceAll('_', ' ') }}</small></div><div v-for="match in matchesByStage[stage.id]" :key="match.id" class="match-row"><span class="round-label">R{{ match.round }} · {{ String(match.position).padStart(2, '0') }}</span><div class="match-teams"><span :class="{ winner: match.sides[0]?.score > match.sides[1]?.score }">{{ participantName(match.sides[0]) }}</span><span :class="{ winner: match.sides[1]?.score > match.sides[0]?.score }">{{ participantName(match.sides[1]) }}</span></div><div class="match-score"><b>{{ match.sides[0]?.registration ? match.sides[0].score : '–' }}</b><b>{{ match.sides[1]?.registration ? match.sides[1].score : '–' }}</b></div><span class="match-status" :class="match.status.toLowerCase()">{{ statusLabel(match.status) }}</span></div></div>
              <div v-else class="empty-state"><span>✳</span><strong>Matches are getting ready.</strong><small>Check back soon for the tournament schedule.</small></div>
            </div>
            <div v-else-if="selectedTab === 'participants'" class="players-grid"><div v-for="(player, index) in participants" :key="player.id" class="player-row"><span>{{ String(index + 1).padStart(2, '0') }}</span><strong>{{ player.user?.displayName ?? player.team?.name ?? 'Participant' }}</strong><i>CONFIRMED</i></div><div v-if="!participants.length" class="empty-state">Participants will appear here.</div></div>
            <div v-if="selectedPools.length" class="standings"><div v-for="pool in selectedPools" :key="pool.poolId" class="stage-block"><div class="stage-title"><span>{{ pool.name }} standings</span><small>TABLE</small></div><div class="standing-head"><span>PLAYER</span><span>W</span><span>D</span><span>L</span><span>PTS</span></div><div v-for="standing in pool.standings" :key="standing.registrationId" class="standing-row"><b>{{ String(standing.rank).padStart(2, '0') }}</b><strong>{{ standing.name }}</strong><span>{{ standing.wins }}</span><span>{{ standing.draws }}</span><span>{{ standing.losses }}</span><em>{{ standing.points }}</em></div></div></div>
          </section>
        </div>
      </section>

      <section id="about" class="bottom-callout"><div class="callout-symbol">E</div><div><div class="eyebrow">READY WHEN YOU ARE</div><h2>Good games are better <span>together.</span></h2></div><a href="#tournaments">Find an event <span>↗</span></a></section>
    </main>
    <footer><a class="brand footer-brand" href="#top"><span class="brand-mark">E</span><span>EPI<span>ckem</span></span></a><span>TOURNAMENTS, WITH A LITTLE MORE <b>✳</b></span><span>© EPIckem 2026</span></footer>
  </div>
</template>

<style>
@import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=DM+Sans:wght@400;500;600;700;800&family=Space+Grotesk:wght@400;500;600;700&display=swap');
:root{font-family:'DM Sans',sans-serif;color:#f5f2ea;background:#f2f0e9;font-synthesis:none;text-rendering:optimizeLegibility;font-optical-sizing:auto;font-weight:400;--ink:#121313;--paper:#f2f0e9;--lime:#d8ff57;--muted:#9a9b91;--mono:'DM Mono',monospace;--display:'Space Grotesk',sans-serif}*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;min-width:320px}.app-shell{max-width:1600px;margin:auto;background:var(--ink);overflow:hidden}.topbar{height:78px;border-bottom:1px solid #ffffff20;display:flex;align-items:center;padding:0 7.2%;gap:70px}.brand{display:flex;align-items:center;gap:10px;text-decoration:none;color:#f7f5ee;font-family:var(--display);font-size:20px;font-weight:700;letter-spacing:-.8px}.brand>span:last-child>span{color:var(--lime)}.brand-mark{width:26px;height:26px;background:var(--lime);color:#161713;display:grid;place-items:center;font-size:15px;clip-path:polygon(0 0,100% 0,100% 76%,72% 100%,0 100%)}nav{display:flex;gap:32px;align-items:center;height:100%}nav a{font-size:12px;color:#a6a69e;text-decoration:none}nav a.active{color:#f4f2e9}.top-cta{margin-left:auto;background:#292b28;color:#f5f2ea;text-decoration:none;padding:11px 15px;border-radius:4px;font-size:11px;font-weight:600}.top-cta span{color:var(--lime);margin-left:15px}.hero{position:relative;padding:94px 9% 0;min-height:570px;background:radial-gradient(ellipse at 70% 45%,#20231c 0,transparent 39%),#121313}.hero-copy{position:relative;z-index:2;max-width:550px}.eyebrow{font:10px var(--mono);letter-spacing:1.45px;color:#b1b2a7;display:flex;align-items:center;gap:9px}.live-dot{height:7px;width:7px;border-radius:50%;background:var(--lime);display:inline-block;box-shadow:0 0 12px #d8ff5790}.hero h1{font:600 clamp(45px,5.5vw,76px)/.99 var(--display);letter-spacing:-4px;margin:27px 0 20px}.hero h1 span{color:var(--lime)}.hero-copy>p{font-size:13px;color:#aaaba1;line-height:1.7;max-width:330px}.primary-button{display:inline-flex;align-items:center;gap:29px;margin-top:22px;padding:14px 17px;background:var(--lime);color:#171912;text-decoration:none;font-size:11px;font-weight:700;border-radius:3px}.primary-button span{font-size:16px}.hero-note{margin-top:42px;font-size:10px;color:#85877d;display:flex;align-items:center;gap:9px}.note-icon{font-size:16px;color:var(--lime)}.hero-art{position:absolute;width:480px;height:370px;right:9%;top:86px}.art-orbit{position:absolute;border:1px solid #ffffff10;border-radius:50%;transform:rotate(-25deg)}.orbit-one{width:450px;height:280px;top:48px;left:8px}.orbit-two{width:350px;height:210px;top:84px;left:60px;border-color:#d8ff5730}.art-label{position:absolute;font:9px var(--mono);letter-spacing:1px;color:#b7b7ad}.art-label span{color:var(--lime);margin-left:10px}.label-top{left:105px;top:42px}.label-bottom{right:12px;bottom:40px}.label-bottom span{display:block;color:#777a70;margin:7px 0}.bracket-card{position:absolute;z-index:2;width:180px;height:50px;border:1px solid #ffffff20;background:#1a1c19;display:flex;align-items:center;gap:11px;padding:0 13px;color:#deddd4;font-size:11px}.bracket-card b{margin-left:auto;font:14px var(--mono);color:#fff}.card-a{left:12px;top:100px}.card-b{left:12px;top:156px}.card-c{left:12px;top:227px}.card-d{left:12px;top:283px}.team-dot{width:7px;height:7px;border-radius:2px}.purple{background:#bd91ff}.orange{background:#ff985e}.mint{background:var(--lime)}.blue{background:#7dc9ff}.bracket-line{position:absolute;border:1px solid #7d8074;border-left:0;width:54px}.line-one{height:56px;top:125px;left:192px}.line-two{height:56px;top:252px;left:192px}.line-three{height:127px;top:153px;left:246px;border-bottom:0;border-radius:0 8px 0 0}.final-card{position:absolute;top:176px;left:301px;width:108px;height:85px;background:var(--lime);color:#1c2014;padding:10px 12px;display:flex;flex-direction:column;justify-content:space-between;z-index:2}.final-card span,.final-card small{font:8px var(--mono);letter-spacing:1px}.final-card div{text-align:center;font-size:23px}.spark{position:absolute;color:var(--lime)}.spark-one{font-size:20px;right:32px;top:77px}.spark-two{font-size:15px;left:20px;bottom:52px;color:#ff9860}.hero-stats{position:absolute;bottom:0;left:9%;right:9%;height:77px;border-top:1px solid #ffffff20;display:flex;align-items:center;gap:30px}.hero-stats>div{display:flex;flex-direction:column;gap:3px}.hero-stats strong{font:17px var(--display);color:#f6f3eb}.hero-stats span{font:8px var(--mono);letter-spacing:.8px;color:#888a80}.hero-stats>i{height:27px;border-left:1px solid #ffffff25}.tournament-section{background:var(--paper);color:var(--ink);padding:75px 9% 86px}.section-heading{display:flex;justify-content:space-between;align-items:end;margin-bottom:32px}.dark-eyebrow{color:#85867c}.section-heading h2,.bottom-callout h2{font:600 clamp(27px,3vw,39px)/1.1 var(--display);letter-spacing:-1.5px;margin:12px 0 0}.section-heading h2 span,.bottom-callout h2 span{color:#8eaa2f}.event-count{font:9px var(--mono);letter-spacing:1px;color:#73756b}.event-count b{color:#89a429;font-size:14px;margin-left:10px}.demo-banner{margin-bottom:20px;padding:12px 14px;background:#e6eccf;font:10px var(--mono);letter-spacing:.5px;color:#556320;display:flex;align-items:center;gap:10px}.demo-banner>span{font-size:15px}.demo-banner small{font:11px 'DM Sans',sans-serif;color:#70765d;letter-spacing:0;margin-left:auto}.content-grid{display:grid;grid-template-columns: .9fr 1.5fr;gap:24px}.event-list{display:flex;flex-direction:column;gap:9px}.event-card{text-align:left;display:flex;align-items:flex-start;gap:13px;padding:17px 14px;background:#e9e7df;border:1px solid transparent;cursor:pointer;color:var(--ink);font-family:inherit;transition:.2s}.event-card:hover{border-color:#b9c68a}.event-card.selected{background:#fff;border-color:#bbcf6d;box-shadow:0 5px 16px #30351a0a}.event-number{font:10px var(--mono);color:#909187;padding-top:2px}.event-info{display:flex;flex-direction:column;gap:7px;min-width:0}.event-game{font:8px var(--mono);letter-spacing:.75px;color:#7e8076;text-transform:uppercase}.event-game i,.event-info small i{font-style:normal;color:#a0a197;margin:0 4px}.event-info strong{font:600 13px var(--display);line-height:1.35}.event-info small{font-size:10px;color:#85867c}.event-arrow{margin-left:auto;color:#8da331;font-size:14px}.aside-tip{padding:19px 15px;margin-top:6px;border-top:1px solid #d6d4ca;display:flex;gap:12px}.aside-tip>span{font-size:18px;color:#8da331}.aside-tip p{font-size:10px;color:#76786f;line-height:1.7;margin:0}.aside-tip strong{color:#33362f}.tournament-detail{background:#fff;border:1px solid #e1dfd7;min-height:400px}.detail-top{padding:24px 25px 20px;display:flex;justify-content:space-between;border-bottom:1px solid #efeee9}.detail-kicker{display:flex;align-items:center;gap:8px;font:8px var(--mono);letter-spacing:.9px;color:#6b6e61}.detail-kicker .live-dot{width:6px;height:6px}.detail-kicker i{font-style:normal;color:#b5b6ad}.detail-top h3{font:600 20px/1.2 var(--display);letter-spacing:-.5px;margin:13px 0 7px}.detail-top p{font-size:10px;color:#898b81;margin:0}.detail-icon{width:36px;height:36px;background:#eff4df;color:#8da331;display:grid;place-items:center;font-size:18px}.detail-meta{display:grid;grid-template-columns:repeat(3,1fr);padding:15px 25px;border-bottom:1px solid #efeee9}.detail-meta div{display:flex;flex-direction:column;gap:6px}.detail-meta span{font:8px var(--mono);letter-spacing:.8px;color:#8a8b81}.detail-meta strong{font:600 10px var(--display);text-transform:capitalize}.detail-tabs{display:flex;gap:22px;padding:0 25px;border-bottom:1px solid #efeee9}.detail-tabs button{border:0;background:transparent;padding:14px 0 11px;font:600 10px 'DM Sans',sans-serif;color:#85867c;cursor:pointer;border-bottom:2px solid transparent}.detail-tabs button.current{color:#20211c;border-color:#9bb638}.detail-tabs button span{font:9px var(--mono);margin-left:4px;color:#9b9d92}.match-content,.players-grid,.standings{padding:8px 25px 20px}.stage-block{margin-top:14px}.stage-title{display:flex;justify-content:space-between;align-items:center;margin-bottom:7px}.stage-title span{font:600 10px var(--display)}.stage-title small{font:8px var(--mono);letter-spacing:.6px;color:#909187;text-transform:uppercase}.match-row{display:grid;grid-template-columns:65px 1fr 35px 75px;align-items:center;gap:9px;padding:10px 0;border-top:1px solid #f0efe9}.round-label{font:8px var(--mono);color:#999a91}.match-teams{display:flex;flex-direction:column;gap:5px;font-size:10px;color:#898b82}.match-teams .winner{font-weight:700;color:#24261f}.match-score{display:flex;flex-direction:column;gap:3px;font:10px var(--mono);text-align:center}.match-status{font:8px var(--mono);text-align:right;color:#888a80}.match-status.completed{color:#849e31}.match-status.ready{color:#c27d45}.match-status.live{color:#a73535}.empty-state{min-height:165px;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:8px;color:#83857a;text-align:center}.empty-state>span{font-size:22px;color:#9bb638}.empty-state strong{font:600 12px var(--display);color:#33352f}.empty-state small{font-size:10px}.player-row{display:flex;align-items:center;gap:13px;padding:12px 0;border-bottom:1px solid #f0efe9}.player-row>span,.player-row i{font:8px var(--mono);color:#93958a}.player-row strong{font:500 11px var(--display)}.player-row i{font-style:normal;margin-left:auto;color:#829934}.standing-head,.standing-row{display:grid;grid-template-columns:35px 1fr repeat(3,26px) 34px;gap:5px;align-items:center;padding:9px 5px;border-bottom:1px solid #efeee9;font-size:9px}.standing-head{font:8px var(--mono);letter-spacing:.6px;color:#96978e}.standing-row b,.standing-row em{font:10px var(--mono);font-style:normal}.standing-row b{color:#8d9f4d}.standing-row strong{font:500 10px var(--display)}.standing-row span{text-align:center;color:#777970}.standing-row em{text-align:right;font-weight:600;color:#71872b}.bottom-callout{padding:38px 9%;background:#d9ff5b;color:#171912;display:flex;align-items:center;gap:20px}.callout-symbol{width:42px;height:42px;background:#171912;color:var(--lime);display:grid;place-items:center;font:700 23px var(--display);clip-path:polygon(0 0,100% 0,100% 76%,72% 100%,0 100%)}.bottom-callout .eyebrow{font-size:8px;color:#626c3f}.bottom-callout h2{font-size:22px;letter-spacing:-.8px;margin-top:6px}.bottom-callout h2 span{color:#566a1d}.bottom-callout>a{margin-left:auto;text-decoration:none;color:#171912;background:#eef9cc;padding:12px 15px;font-size:10px;font-weight:700}.bottom-callout>a span{margin-left:18px}footer{min-height:74px;padding:0 7.2%;display:flex;align-items:center;justify-content:space-between;color:#8c8e83}footer>span{font:8px var(--mono);letter-spacing:.8px}footer>span b{color:var(--lime);margin-left:4px}.footer-brand{font-size:15px}.footer-brand .brand-mark{width:21px;height:21px;font-size:12px}.loading-state{padding:50px;text-align:center;color:#888a80;font-size:12px}@media(max-width:900px){.hero{padding-left:6%;padding-right:6%}.hero-art{right:1%;transform:scale(.82);transform-origin:center right;opacity:.8}.tournament-section{padding-left:6%;padding-right:6%}.content-grid{grid-template-columns:.85fr 1.25fr;gap:14px}.topbar{padding:0 6%}}@media(max-width:680px){.topbar{height:65px;gap:18px}.brand{font-size:17px}.topbar nav{display:none}.top-cta{padding:10px;font-size:10px}.hero{min-height:740px;padding:62px 7% 0}.hero h1{font-size:53px;letter-spacing:-3px}.hero-art{top:340px;right:50%;transform:translateX(50%) scale(.78);transform-origin:center top;opacity:1}.hero-note{margin-top:25px}.hero-stats{left:7%;right:7%;gap:13px;height:70px}.hero-stats strong{font-size:14px}.hero-stats span{font-size:6px;letter-spacing:.3px}.tournament-section{padding:52px 6% 60px}.section-heading{align-items:flex-start;gap:10px}.section-heading h2{font-size:29px}.event-count{padding-top:18px;white-space:nowrap;font-size:7px}.demo-banner{align-items:flex-start;flex-wrap:wrap}.demo-banner small{width:100%;margin-left:25px}.content-grid{display:flex;flex-direction:column}.event-list{display:grid;grid-template-columns:1fr 1fr}.event-card{padding:12px 9px;gap:8px}.event-number{font-size:8px}.event-game{font-size:6px;letter-spacing:.3px}.event-info strong{font-size:10px}.event-info small{font-size:8px}.event-arrow{font-size:11px}.aside-tip{display:none}.tournament-detail{min-height:380px}.detail-top{padding:19px 15px}.detail-top h3{font-size:17px}.detail-meta{padding:14px 15px}.detail-meta strong{font-size:8px}.detail-tabs{padding:0 15px}.match-content,.players-grid,.standings{padding-left:15px;padding-right:15px}.match-row{grid-template-columns:48px 1fr 27px 55px;gap:5px}.match-teams,.match-status{font-size:8px}.bottom-callout{padding:29px 6%;gap:12px}.callout-symbol{width:34px;height:34px;flex-shrink:0}.bottom-callout h2{font-size:16px}.bottom-callout .eyebrow{font-size:6px}.bottom-callout>a{padding:11px;font-size:8px;white-space:nowrap}.bottom-callout>a span{margin-left:5px}footer{padding:18px 6%;flex-wrap:wrap;gap:13px}footer>span{font-size:6px}footer>span:nth-child(2){order:3;width:100%;text-align:center}}@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}*{transition:none!important}}
</style>
