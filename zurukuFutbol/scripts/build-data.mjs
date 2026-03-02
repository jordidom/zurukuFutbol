// scripts/build-data.mjs
import fs from "fs/promises";

const BASE = "https://api.football-data.org/v4";
const TOKEN = process.env.FOOTBALL_DATA_TOKEN;

// Competiciones objetivo (LaLiga y Premier)
const CODES = [
  { code: "PD", name: "LaLiga" },
  { code: "PL", name: "Premier League" },
];

function mustToken() {
  if (!TOKEN) throw new Error("Falta FOOTBALL_DATA_TOKEN (GitHub Secret).");
}

async function getJson(path, params = {}) {
  mustToken();
  const url = new URL(`${BASE}${path}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));

  const res = await fetch(url, { headers: { "X-Auth-Token": TOKEN } });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`HTTP ${res.status} ${path}: ${txt}`);
  }
  return res.json();
}

// YYYY-MM-DD
function isoDate(d) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

async function build() {
  // Rango de partidos: últimos 14 días y próximos 14 días (ajústalo si quieres)
  const now = new Date();
  const from = new Date(now);
  from.setUTCDate(from.getUTCDate() - 14);
  const to = new Date(now);
  to.setUTCDate(to.getUTCDate() + 14);

  const dateFrom = isoDate(from);
  const dateTo = isoDate(to);

  const teams = {};
  const standings = {};
  const matches = [];

  for (const c of CODES) {
    // Teams: /competitions/{code}/teams :contentReference[oaicite:2]{index=2}
    const teamsData = await getJson(`/competitions/${c.code}/teams`);
    teams[c.code] = (teamsData.teams || []).map((t) => ({
      id: t.id,
      name: t.name,
      shortName: t.shortName,
      tla: t.tla,
      crest: t.crest,
    }));

    // Standings: /competitions/{code}/standings :contentReference[oaicite:3]{index=3}
    const standingsData = await getJson(`/competitions/${c.code}/standings`);
    const blocks = standingsData.standings || [];
    const total = blocks.find((s) => s.type === "TOTAL") || blocks[0];
    const table = (total && total.table) ? total.table : [];

    standings[c.code] = table.map((r) => ({
      position: r.position,
      team: r.team?.name,
      points: r.points,
      played: r.playedGames,
      won: r.won,
      draw: r.draw,
      lost: r.lost,
      gf: r.goalsFor,
      ga: r.goalsAgainst,
      gd: r.goalDifference,
      form: "-----",
    }));

    // Matches: /competitions/{code}/matches con dateFrom/dateTo :contentReference[oaicite:4]{index=4}
    const matchesData = await getJson(`/competitions/${c.code}/matches`, { dateFrom, dateTo });
    for (const m of matchesData.matches || []) {
      matches.push({
        id: m.id,
        competition_code: c.code,
        competition: c.name,
        matchday: m.matchday,
        kickoff: m.utcDate,
        venue: null,
        home_team: m.homeTeam?.name,
        away_team: m.awayTeam?.name,
        home_goals: m.score?.fullTime?.home ?? null,
        away_goals: m.score?.fullTime?.away ?? null,
        status: m.status, // SCHEDULED / FINISHED / IN_PLAY ...
        note: "",
      });
    }
  }

  const data = {
    competitions: CODES,
    featured: [
      { tag: "ACTUALIZADO", title: "Datos regenerados automáticamente", subtitle: `Rango partidos: ${dateFrom} → ${dateTo}` },
      { tag: "LIGAS", title: "LaLiga y Premier", subtitle: "Equipos, tabla y partidos" },
      { tag: "FRONTEND", title: "Web estática", subtitle: "Solo HTML/CSS/JS leyendo data.json" },
    ],
    news: [
      { category: "SISTEMA", date: isoDate(now), title: "data.json actualizado", summary: "Actualización automática desde GitHub Actions." },
    ],
    teams,
    matches,
    standings,
  };

  await fs.mkdir("frontend", { recursive: true });
  await fs.writeFile("frontend/data.json", JSON.stringify(data, null, 2), "utf-8");
}

build().then(() => console.log("OK: frontend/data.json generado")).catch((e) => {
  console.error(e);
  process.exit(1);
});