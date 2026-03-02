const el = (sel) => document.querySelector(sel);
const els = (sel) => [...document.querySelectorAll(sel)];

const state = {
  competitions: [],
  featured: [],
  matches: [],
  standingsByCompetition: {},
  standings: [],
  news: [],
  featuredIndex: 0,
  filters: { competition: "", team: "", matchday: "" },
};

function fmtDateTime(iso) {
  const d = new Date(iso);
  return new Intl.DateTimeFormat("es-ES", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

function bubble(letter) {
  const cls = letter === "W" ? "w" : letter === "D" ? "d" : "l";
  return `<span class="bubble ${cls}">${letter}</span>`;
}

async function loadLocalData() {
  const res = await fetch("./data.json");
  if (!res.ok) throw new Error("No se pudo cargar data.json");
  return res.json();
}

function setActiveNavFromHash() {
  const hash = location.hash || "#partidos";
  els(".nav__link").forEach((a) =>
    a.classList.toggle("is-active", a.getAttribute("href") === hash)
  );
}

function renderCompetitions() {
  const select = el("#competitionSelect");
  select.innerHTML = state.competitions
    .map((c) => `<option value="${c.code}">${c.name} (${c.code})</option>`)
    .join("");

  // default: primera competición
  select.value = state.filters.competition || state.competitions[0]?.code || "PD";
}

function renderFeatured() {
  const track = el("#featuredTrack");
  const dots = el("#featuredDots");

  track.innerHTML = state.featured
    .map(
      (item) => `
      <article class="featuredCard">
        <span class="featuredCard__tag">★ ${item.tag}</span>
        <h3>${item.title}</h3>
        <p>${item.subtitle}</p>
      </article>
    `
    )
    .join("");

  dots.innerHTML = state.featured
    .map(
      (_, i) =>
        `<span class="dot ${
          i === state.featuredIndex ? "is-active" : ""
        }" data-dot="${i}"></span>`
    )
    .join("");

  track.style.transform = `translateX(-${state.featuredIndex * 100}%)`;

  els("[data-dot]").forEach((d) => {
    d.onclick = () => {
      state.featuredIndex = Number(d.dataset.dot);
      renderFeatured();
    };
  });
}

function renderMatches() {
  const grid = el("#matchesGrid");
  const meta = el("#matchesMeta");

  const { competition, team, matchday } = state.filters;

  let matches = [...state.matches];

  // Filtra por competición (local, ahora sí tiene sentido)
  if (competition) {
    matches = matches.filter((m) => m.competition_code === competition);
  }

  // filtro por equipo (local)
  if (team) {
    const t = team.trim().toLowerCase();
    matches = matches.filter(
      (m) =>
        (m.home_team || "").toLowerCase().includes(t) ||
        (m.away_team || "").toLowerCase().includes(t)
    );
  }

  // filtro por jornada (local)
  if (matchday) {
    matches = matches.filter((m) => String(m.matchday) === String(matchday));
  }

  meta.textContent = `${matches.length} partido(s)`;

  if (!matches.length) {
    grid.innerHTML = `<div class="hint">No hay partidos con esos filtros.</div>`;
    return;
  }

  grid.innerHTML = matches
    .map((m) => {
      const played = m.status === "FT" || m.status === "LIVE";
      const score =
        played && m.home_goals != null && m.away_goals != null
          ? `${m.home_goals} - ${m.away_goals}`
          : "—";

      const chipText =
        m.status === "LIVE" ? "EN DIRECTO" : m.status === "FT" ? "FINAL" : "PRÓXIMO";

      return `
        <article class="match">
          <div class="match__top">
            <span class="chip">${m.competition} · J${m.matchday}</span>
            <span>${m.kickoff ? fmtDateTime(m.kickoff) : "—"}</span>
          </div>

          <div class="match__row">
            <div class="team">
              <b>${m.home_team || "—"}</b>
              <span>${m.venue || "—"}</span>
            </div>
            <div class="score">${score}</div>
            <div class="team" style="text-align:right">
              <b>${m.away_team || "—"}</b>
              <span>${chipText}</span>
            </div>
          </div>

          <div class="match__bottom">
            <span class="hint">${m.note || ""}</span>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderStandings() {
  const tbody = el("#standingsTable tbody");
  const meta = el("#standingsMeta");

  meta.textContent = `${state.standings.length} equipos`;

  tbody.innerHTML = state.standings
    .map(
      (r) => `
      <tr>
        <td class="pos">${r.position}</td>
        <td><b>${r.team}</b></td>
        <td><b>${r.points}</b></td>
        <td>${r.played}</td>
        <td>${r.won}</td>
        <td>${r.draw}</td>
        <td>${r.lost}</td>
        <td>${r.gf}</td>
        <td>${r.ga}</td>
        <td>${r.gd}</td>
        <td>
          <span class="form">
            ${(r.form || "-----").split("").map(bubble).join("")}
          </span>
        </td>
      </tr>
    `
    )
    .join("");
}

function renderNews() {
  const list = el("#newsList");
  list.innerHTML = state.news
    .map(
      (n) => `
      <article class="newsItem">
        <div class="newsItem__kicker">${n.category} · ${n.date}</div>
        <h3>${n.title}</h3>
        <p>${n.summary}</p>
      </article>
    `
    )
    .join("");
}

// Modal: ya no se usa, pero lo dejamos sin romper nada
function closeModal() {
  const modal = el("#modal");
  modal?.classList.remove("is-open");
  modal?.setAttribute("aria-hidden", "true");
}

async function loadAll() {
  const data = await loadLocalData();

  state.competitions = data.competitions || [];
  state.featured = data.featured || [];
  state.news = data.news || [];
  state.matches = data.matches || [];
  state.standingsByCompetition = data.standings || {};

  // default competition
  if (!state.filters.competition) {
    state.filters.competition = state.competitions[0]?.code || "PD";
  }

  // standings por competición seleccionada
  state.standings = state.standingsByCompetition[state.filters.competition] || [];

  renderCompetitions();
  renderFeatured();
  renderMatches();
  renderStandings();
  renderNews();
}

function bindUI() {
  el("#year").textContent = new Date().getFullYear();

  window.addEventListener("hashchange", setActiveNavFromHash);
  setActiveNavFromHash();

  el("#btnApply").onclick = () => {
    state.filters.competition = el("#competitionSelect").value;
    state.filters.team = el("#teamInput").value;
    state.filters.matchday = el("#matchdayInput").value;

    // recarga tabla local según competición
    state.standings = state.standingsByCompetition[state.filters.competition] || [];

    renderMatches();
    renderStandings();
  };

  el("#btnReset").onclick = () => {
    state.filters = { competition: state.competitions[0]?.code || "PD", team: "", matchday: "" };
    el("#competitionSelect").value = state.filters.competition;
    el("#teamInput").value = "";
    el("#matchdayInput").value = "";
    state.standings = state.standingsByCompetition[state.filters.competition] || [];
    renderMatches();
    renderStandings();
  };

  el("#featuredPrev").onclick = () => {
    state.featuredIndex =
      (state.featuredIndex - 1 + state.featured.length) % state.featured.length;
    renderFeatured();
  };
  el("#featuredNext").onclick = () => {
    state.featuredIndex = (state.featuredIndex + 1) % state.featured.length;
    renderFeatured();
  };

  // Modal close (aunque no lo uses)
  el("#modal")?.addEventListener("click", (e) => {
    if (e.target.dataset.close) closeModal();
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeModal();
  });

  // Theme
  el("#btnTheme").onclick = () => {
    const root = document.documentElement;
    const next = root.getAttribute("data-theme") === "light" ? "" : "light";
    if (next) root.setAttribute("data-theme", next);
    else root.removeAttribute("data-theme");
    localStorage.setItem("theme", next || "dark");
  };

  const saved = localStorage.getItem("theme");
  if (saved === "light") document.documentElement.setAttribute("data-theme", "light");
}

bindUI();
loadAll().catch((err) => {
  console.error(err);
  alert("No se pudo cargar data.json. Asegúrate de abrir la web con un servidor local.");
});