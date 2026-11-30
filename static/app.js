let currentSport = "cricket";
let refreshTimer;

function safeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;",
    '"':"&quot;", "'":"&#39;"
  })[c]);
}

function formatTime(value) {
  if (!value) return "Time unavailable";
  const d = new Date(value);
  if (isNaN(d.getTime())) return value;

  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  }).format(d) + " IST";
}

function getMatches(data) {
  if (Array.isArray(data)) return data;
  return data?.matches || data?.data || data?.results || [];
}

function renderMatches(data) {
  const list = getMatches(data);
  const box = document.getElementById("matches");

  if (!list.length) {
    box.innerHTML = '<div class="match">No matches available.</div>';
    return;
  }

  box.innerHTML = list.map((m, i) => {
    const live = (m.status || "").toLowerCase() === "live";

    return `
      <article class="match" id="match-${i}">
        <div class="match-top">
          <span>${safeText(m.competition || "Sports Match")}</span>
          <span class="${live ? "live" : ""}">
            ${live ? "🔴 LIVE" : safeText((m.status || "upcoming").toUpperCase())}
          </span>
        </div>

        <div class="teams">
          <div class="team">
            ${safeText(m.home || "Home")}
            <div class="score" id="home-${i}">
              ${safeText(m.home_score || "—")}
            </div>
            <div class="details" id="home-overs-${i}"></div>
          </div>

          <div class="vs">VS</div>

          <div class="team">
            ${safeText(m.away || "Away")}
            <div class="score" id="away-${i}">
              ${safeText(m.away_score || "—")}
            </div>
            <div class="details" id="away-overs-${i}"></div>
          </div>
        </div>

        <div class="details">${safeText(formatTime(m.time))}</div>
        <div class="details" id="status-${i}">
          ${safeText(m.status_text || "")}
        </div>
        <div class="details" id="score-note-${i}">
          ${m.url ? "Loading detailed score..." : "Detailed score unavailable."}
        </div>
      </article>
    `;
  }).join("");

  // Fetch detailed scores for matches that have a match URL.
  list.forEach((m, i) => {
    if (m.url) loadMatchDetail(m, i);
  });
}

async function loadMatchDetail(match, index) {
  try {
    const slug = match.url.split("/").filter(Boolean).pop();
    if (!slug) return;

    const response = await fetch(
      `/api/match?sport=${encodeURIComponent(currentSport)}&slug=${encodeURIComponent(slug)}`
    );

    if (!response.ok) throw new Error("Details unavailable");

    const result = await response.json();
    const detail = result.match;

    if (!detail) return;

    const homeScore = document.getElementById(`home-${index}`);
    const awayScore = document.getElementById(`away-${index}`);
    const homeOvers = document.getElementById(`home-overs-${index}`);
    const awayOvers = document.getElementById(`away-overs-${index}`);
    const status = document.getElementById(`status-${index}`);
    const note = document.getElementById(`score-note-${index}`);

    if (!homeScore || !awayScore) return;

    homeScore.textContent = detail.home_score || "—";
    awayScore.textContent = detail.away_score || "—";

    if (currentSport === "cricket" && detail.cricket) {
      const h = detail.cricket.home || {};
      const a = detail.cricket.away || {};

      homeScore.textContent =
        `${h.runs ?? "—"}/${h.wickets ?? "—"}`;

      awayScore.textContent =
        `${a.runs ?? "—"}/${a.wickets ?? "—"}`;

      homeOvers.textContent = h.overs ? `${h.overs} overs` : "";
      awayOvers.textContent = a.overs ? `${a.overs} overs` : "";
    }

    if (status) {
      status.textContent = detail.status_text || detail.status || "";
    }

    if (note) {
      note.textContent = "Detailed score updated";
    }

    const card = document.getElementById(`match-${index}`);
    if (card && currentSport === "cricket") {
      const oldExtra = card.querySelector(".scorecard-extra");
      if (oldExtra) oldExtra.remove();
      card.insertAdjacentHTML(
        "beforeend",
        renderCricketCommentary(detail, index)
      );
    }

  } catch (error) {
    const note = document.getElementById(`score-note-${index}`);
    if (note) note.textContent = "Detailed score not available right now.";
  }
}

async function loadSport(sport, button) {
  currentSport = sport;

  document.getElementById("sportTitle").textContent =
    sport.charAt(0).toUpperCase() + sport.slice(1) + " Scores";

  document.getElementById("status").textContent = "Loading scores...";
  document.getElementById("matches").innerHTML = "";

  document.querySelectorAll(".tabs button").forEach(b =>
    b.classList.remove("active")
  );

  if (button) button.classList.add("active");

  try {
    const response = await fetch("/api/matches?sport=" + sport);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Could not load scores");
    }

    renderMatches(data);

    document.getElementById("status").textContent =
      "Updated: " + new Date().toLocaleTimeString("en-IN");

  } catch (error) {
    document.getElementById("status").textContent = error.message;
    document.getElementById("matches").innerHTML =
      '<div class="match">Sports data temporarily unavailable.</div>';
  }

  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => loadSport(currentSport), 60000);
}

loadSport("cricket", document.querySelector(".tabs button"));



function renderCricketCommentary(detail, index) {
  const cricket = detail.cricket_commentary;
  if (!cricket || !Array.isArray(cricket.innings)) return "";

  return cricket.innings.map(inning => {
    const overs = inning.overs || [];
    const lastOvers = overs.slice(-2);

    return `
      <div class="scorecard-extra">
        <h3>${inning.team === "home" ? safeText(detail.home) : safeText(detail.away)}
          - Innings ${inning.inning}</h3>
        ${lastOvers.map(over => `
          <div class="over-block">
            <strong>Over ${over.over}</strong>
            <div class="ball-list">
              ${(over.balls || []).map(ball => {
                let label = ball.extra || ball.runs;
                if (!ball.extra && ball.runs === 0) label = "•";
                return `<span class="ball">${safeText(label)}</span>`;
              }).join("")}
            </div>
            <small>Over runs: ${over.runs}</small>
          </div>
        `).join("")}
      </div>
    `;
  }).join("");
}
