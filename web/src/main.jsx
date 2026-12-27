import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./app.css";
import { api } from "./api";

/* ============================================================================
   Mock showcase data (used on Home showcase & optional preview toggle)
   ============================================================================ */

const METRIC_BOARDS = {
  f1_macro: {
    id: "f1_macro",
    label: "F1 macro",
    competition: "Mediterranean Crop Health",
    higherIsBetter: true,
    min: 0.72,
    max: 0.90,
    ticks: [0.72, 0.765, 0.81, 0.855, 0.90],
    precision: 4,
    note: "Multiclass leaf disease classification · 18,400 rows",
    entries: [
      { id: "overfitters", team: "overfitters", publicScore: 0.8842, privateScore: 0.8315, submissions: 19, jitterY: -12 },
      { id: "atlas-ml", team: "Atlas ML", publicScore: 0.8694, privateScore: 0.8781, submissions: 14, jitterY: 8 },
      { id: "you", team: "solstice_lab (you)", publicScore: 0.8576, privateScore: 0.8664, submissions: 7, jitterY: -22, isYou: true },
      { id: "grad-boost", team: "Tree Huggers", publicScore: 0.8482, privateScore: 0.8548, submissions: 11, jitterY: 16 },
      { id: "medina-ai", team: "Medina Vision", publicScore: 0.8390, privateScore: 0.8194, submissions: 16, jitterY: -4 },
      { id: "baseline-fc", team: "Linear Baseline", publicScore: 0.7945, privateScore: 0.8012, submissions: 3, jitterY: 12 },
      { id: "zero-shot", team: "Zero Shot Club", publicScore: 0.7580, privateScore: 0.7631, submissions: 5, jitterY: -10 },
    ],
  },
  mae: {
    id: "mae",
    label: "MAE",
    competition: "Coastal Solar Forecast",
    higherIsBetter: false,
    min: 2.0,
    max: 6.0,
    ticks: [6.0, 5.0, 4.0, 3.0, 2.0],
    precision: 3,
    note: "Hourly MW output error · lower is better (axis flipped right)",
    entries: [
      { id: "wind-ward", team: "GridKeepers", publicScore: 2.412, privateScore: 2.684, submissions: 15, jitterY: -8 },
      { id: "you", team: "solstice_lab (you)", publicScore: 2.648, privateScore: 2.295, submissions: 9, jitterY: -22, isYou: true },
      { id: "sahara-ts", team: "Dune Series", publicScore: 2.790, privateScore: 2.541, submissions: 12, jitterY: 14 },
      { id: "fourier", team: "Fourier Crew", publicScore: 3.120, privateScore: 3.245, submissions: 8, jitterY: -10 },
      { id: "prophet-x", team: "Seasonal Drift", publicScore: 3.480, privateScore: 3.091, submissions: 18, jitterY: 10 },
      { id: "lag-only", team: "Yesterday Lag", publicScore: 4.520, privateScore: 4.615, submissions: 4, jitterY: -6 },
      { id: "mean-base", team: "Flat Mean", publicScore: 5.410, privateScore: 5.388, submissions: 1, jitterY: 12 },
    ],
  },
  rmse: {
    id: "rmse",
    label: "RMSE",
    competition: "Port Turnaround ETA",
    higherIsBetter: false,
    min: 1.5,
    max: 5.5,
    ticks: [5.5, 4.5, 3.5, 2.5, 1.5],
    precision: 3,
    note: "Vessel berth delay in hours · outlier-sensitive error",
    entries: [
      { id: "harbor-ops", team: "Harbor Ops", publicScore: 1.984, privateScore: 2.340, submissions: 13, jitterY: 10 },
      { id: "maritime", team: "AnchorNet", publicScore: 2.115, privateScore: 1.872, submissions: 11, jitterY: -12 },
      { id: "you", team: "solstice_lab (you)", publicScore: 2.390, privateScore: 2.104, submissions: 6, jitterY: -22, isYou: true },
      { id: "keel", team: "Keel & Compass", publicScore: 2.742, privateScore: 2.910, submissions: 17, jitterY: 14 },
      { id: "cargo-ml", team: "CargoFlow", publicScore: 3.180, privateScore: 2.815, submissions: 9, jitterY: -4 },
      { id: "naive-q", team: "Queue Naive", publicScore: 4.305, privateScore: 4.490, submissions: 2, jitterY: 12 },
    ],
  },
};

const DATASETS = [
  {
    id: "clinical",
    title: "Clinical Readmission Cohort",
    version: "v2 · Frozen",
    fileName: "clinical_readmission_v2.csv",
    size: "42.8 MB",
    rows: "84,210",
    license: "CC BY 4.0",
    description:
      "Synthetic discharge summaries built for imbalanced classification benchmarks. Version 2 fixes lab-unit normalization without altering Version 1 files.",
    columns: [
      { key: "patient_id", type: "string" },
      { key: "age", type: "int" },
      { key: "bmi", type: "float" },
      { key: "glucose_mg", type: "int" },
      { key: "systolic_bp", type: "int" },
      { key: "smoker", type: "bool" },
      { key: "region", type: "category" },
      { key: "readmitted_30d", type: "target" },
    ],
    sampleRows: [
      { patient_id: "PT-00841", age: 62, bmi: "28.4", glucose_mg: 142, systolic_bp: 138, smoker: "false", region: "North", readmitted_30d: 1 },
      { patient_id: "PT-00842", age: 44, bmi: "23.1", glucose_mg: 96, systolic_bp: 118, smoker: "false", region: "Coast", readmitted_30d: 0 },
      { patient_id: "PT-00843", age: 71, bmi: "31.7", glucose_mg: 184, systolic_bp: 152, smoker: "true", region: "Central", readmitted_30d: 1 },
      { patient_id: "PT-00844", age: 35, bmi: "21.9", glucose_mg: 88, systolic_bp: 112, smoker: "false", region: "South", readmitted_30d: 0 },
      { patient_id: "PT-00845", age: 58, bmi: "26.8", glucose_mg: 119, systolic_bp: 134, smoker: "true", region: "Coast", readmitted_30d: 0 },
      { patient_id: "PT-00846", age: 67, bmi: "29.2", glucose_mg: 161, systolic_bp: 146, smoker: "false", region: "North", readmitted_30d: 1 },
    ],
  },
  {
    id: "solar",
    title: "North Africa Solar Yield",
    version: "v1 · Frozen",
    fileName: "na_solar_yield_v1.csv",
    size: "118.4 MB",
    rows: "262,080",
    license: "MIT",
    description:
      "Hourly irradiance, wind speed, dust optical depth, and inverter telemetry recorded across 14 stations for MAE and RMSE regression testing.",
    columns: [
      { key: "obs_id", type: "string" },
      { key: "station", type: "category" },
      { key: "ghi_wm2", type: "float" },
      { key: "temp_c", type: "float" },
      { key: "wind_ms", type: "float" },
      { key: "dust_idx", type: "float" },
      { key: "output_mw", type: "target" },
    ],
    sampleRows: [
      { obs_id: "SL-10401", station: "DJB-01", ghi_wm2: "812.4", temp_c: "31.2", wind_ms: "4.8", dust_idx: "0.14", output_mw: "18.92" },
      { obs_id: "SL-10402", station: "GAB-04", ghi_wm2: "744.1", temp_c: "29.6", wind_ms: "6.1", dust_idx: "0.22", output_mw: "16.45" },
      { obs_id: "SL-10403", station: "TOZ-02", ghi_wm2: "905.8", temp_c: "36.4", wind_ms: "3.2", dust_idx: "0.31", output_mw: "20.14" },
      { obs_id: "SL-10404", station: "SFA-07", ghi_wm2: "688.0", temp_c: "27.8", wind_ms: "5.5", dust_idx: "0.09", output_mw: "15.80" },
      { obs_id: "SL-10405", station: "DJB-01", ghi_wm2: "512.3", temp_c: "28.9", wind_ms: "5.1", dust_idx: "0.16", output_mw: "11.64" },
    ],
  },
];

const PIPELINE_STEPS = [
  { key: "upload", label: "Uploading CSV" },
  { key: "pending", label: "Queued · Pending" },
  { key: "scoring", label: "Scoring" },
  { key: "scored", label: "Scored · 0.8664" },
];

const PROMPT_DISMISS_KEY = "arena_auth_prompt_dismissed_v1";

/* ============================================================================
   Adapters & Helpers
   ============================================================================ */

function parseHashRoute(rawHash) {
  const clean = (rawHash || "#/").replace(/^#/, "").replace(/\/+$/, "") || "/";
  if (clean === "/competitions") {
    return { page: "competitions", slug: null };
  }
  if (clean.startsWith("/competitions/")) {
    const rawSlug = clean.slice("/competitions/".length).split("/")[0];
    if (rawSlug) {
      try {
        return { page: "competition-detail", slug: decodeURIComponent(rawSlug) };
      } catch {
        return { page: "competition-detail", slug: rawSlug };
      }
    }
    return { page: "competitions", slug: null };
  }
  return { page: "home", slug: null };
}

function deadlineLabel(endsAt, status) {
  if (status === "Closed") return "Closed";
  if (!endsAt) return "Open";
  const days = Math.ceil((new Date(endsAt) - Date.now()) / 86400000);
  if (Number.isNaN(days)) return "Open";
  return days > 1 ? `Closes in ${days} days` : "Closes soon";
}

function toCard(c, i) {
  return {
    id: c.slug,
    slug: c.slug,
    index: String(i + 1).padStart(2, "0"),
    title: c.title,
    host: c.host || "",
    brief: c.host ? `Hosted by ${c.host}` : "",
    status: c.status,
    metric: "MAE",
    higherIsBetter: false,
    deadline: deadlineLabel(c.endsAt, c.status),
    spark: [20, 35, 50, 62, 75, 85, 92], // decorative
    csvFormat: "id,target\n1,0\n2,0\n3,0",
    rules: [],
    trainFile: null,
    testFile: null,
  };
}

function boardFromApi(title, items, me) {
  if (!items || items.length === 0) return null;
  const scores = items.map((i) => i.score);
  const lo = Math.min(...scores);
  const hi = Math.max(...scores);
  const pad = Math.max((hi - lo) * 0.15, 0.5);
  const min = lo >= 0 ? Math.max(0, lo - pad) : lo - pad;
  const max = hi + pad;
  const jitter = [-12, 8, -22, 16, -4, 12, -10];
  return {
    id: "mae",
    label: "MAE",
    competition: title,
    higherIsBetter: false,
    min,
    max,
    precision: 3,
    note: "Lower is better",
    ticks: Array.from({ length: 5 }, (_, k) => max - ((max - min) * k) / 4),
    entries: items.map((e, i) => ({
      id: e.userName,
      team: e.userName + (e.userName === me ? " (you)" : ""),
      publicScore: e.score,
      privateScore: e.score,
      submissions: e.entries,
      jitterY: jitter[i % jitter.length],
      isYou: e.userName === me,
    })),
  };
}

function scoreToPercent(score, board) {
  const span = board.max - board.min;
  if (span <= 0) return 50;
  const raw = board.higherIsBetter
    ? ((score - board.min) / span) * 100
    : ((board.max - score) / span) * 100;
  return Math.max(2, Math.min(98, raw));
}

function rankEntries(entries, higherIsBetter, key) {
  const sorted = [...entries].sort((a, b) =>
    higherIsBetter ? b[key] - a[key] : a[key] - b[key]
  );
  const map = {};
  sorted.forEach((entry, idx) => {
    map[entry.id] = idx + 1;
  });
  return map;
}

function submissionToneClass(status) {
  const s = (status || "").toLowerCase();
  if (s === "scored") return "is-scored";
  if (s === "failed" || s === "error") return "is-failed";
  return "is-pending";
}

function filenameFromHeader(header, fallback) {
  if (!header) return fallback;
  const utf8Match = header.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim().replace(/^"|"$/g, ""));
    } catch {
      /* fall through to plain filename */
    }
  }
  const plainMatch = header.match(/filename\s*=\s*"?([^";]+)"?/i);
  return plainMatch?.[1]?.trim() || fallback;
}

async function downloadCompetitionFile(slug, file, fallbackName) {
  const res = await fetch(
    `/api/competitions/${encodeURIComponent(slug)}/files/${encodeURIComponent(file.id)}`
  );
  if (!res.ok) {
    const isJson = (res.headers.get("content-type") || "").includes("json");
    const body = isJson ? await res.json().catch(() => null) : null;
    const msg =
      (body?.errors && Object.values(body.errors).flat()[0]) ||
      body?.detail ||
      body?.title ||
      (res.status === 401
        ? "Please sign in to download this file."
        : res.status === 403
          ? "You don't have permission to download this file."
          : res.status === 404
            ? `${fallbackName} was not found.`
            : `Download failed (${res.status})`);
    throw new Error(msg);
  }

  const blob = await res.blob();
  const fileName = filenameFromHeader(
    res.headers.get("content-disposition"),
    file.fileName || fallbackName
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return fileName;
}

/* ============================================================================
   Shared UI Primitives
   ============================================================================ */

function MagneticButton({
  children,
  className = "",
  onClick,
  magnetic = true,
  cursorLabel,
  ...rest
}) {
  const ref = useRef(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const handleMove = (e) => {
    if (!magnetic || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    setOffset({ x: dx * 0.24, y: dy * 0.28 });
  };

  const handleLeave = () => setOffset({ x: 0, y: 0 });

  return (
    <span
      ref={ref}
      className="magnetic-wrap"
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={{
        transform: magnetic
          ? `translate3d(${offset.x.toFixed(1)}px, ${offset.y.toFixed(1)}px, 0)`
          : "none",
      }}
    >
      <button
        type="button"
        className={className}
        onClick={onClick}
        data-cursor={cursorLabel}
        {...rest}
      >
        {children}
      </button>
    </span>
  );
}

function CustomCursor({ enabled }) {
  const dotRef = useRef(null);
  const ringRef = useRef(null);
  const [visible, setVisible] = useState(false);
  const [label, setLabel] = useState("");
  const [onDark, setOnDark] = useState(false);
  const [pressed, setPressed] = useState(false);

  useEffect(() => {
    if (!enabled) return undefined;

    const pointer = { x: -100, y: -100 };
    const ring = { x: -100, y: -100 };
    let rafId = 0;

    const handleMove = (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      setVisible(true);

      const target = e.target instanceof Element ? e.target : null;
      const cursorHost = target ? target.closest("[data-cursor]") : null;
      setLabel(cursorHost ? cursorHost.getAttribute("data-cursor") || "" : "");
      setOnDark(Boolean(target && target.closest("[data-dark-surface]")));

      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${pointer.x}px, ${pointer.y}px, 0)`;
      }
    };

    const handleLeave = () => setVisible(false);
    const handleDown = () => setPressed(true);
    const handleUp = () => setPressed(false);

    const animate = () => {
      ring.x += (pointer.x - ring.x) * 0.16;
      ring.y += (pointer.y - ring.y) * 0.16;
      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${ring.x.toFixed(1)}px, ${ring.y.toFixed(1)}px, 0)`;
      }
      rafId = requestAnimationFrame(animate);
    };

    window.addEventListener("mousemove", handleMove, { passive: true });
    document.addEventListener("mouseleave", handleLeave);
    window.addEventListener("mousedown", handleDown);
    window.addEventListener("mouseup", handleUp);
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("mousemove", handleMove);
      document.removeEventListener("mouseleave", handleLeave);
      window.removeEventListener("mousedown", handleDown);
      window.removeEventListener("mouseup", handleUp);
    };
  }, [enabled]);

  if (!enabled) return null;

  const isPill = Boolean(label);

  return (
    <>
      <div
        ref={dotRef}
        aria-hidden="true"
        className={`cursor-dot ${visible ? "is-active" : ""} ${onDark ? "is-on-dark" : ""} ${isPill ? "is-pill" : ""}`}
      />
      <div
        ref={ringRef}
        aria-hidden="true"
        className={`cursor-ring ${visible ? "is-active" : ""} ${onDark ? "is-on-dark" : ""} ${isPill ? "is-pill" : ""} ${pressed ? "is-pressed" : ""}`}
      >
        {isPill ? <span className="cursor-ring-label">{label}</span> : null}
      </div>
    </>
  );
}

/* ============================================================================
   Reusable Score Line + Leaderboard Card
   ============================================================================ */

function ScoreLineCard({
  board,
  isPrivate = false,
  badgeText,
  hoveredTeamId,
  onHoverTeam,
  compact = false,
  showLegendPrivate = true,
  emptyState = null,
}) {
  const entries = useMemo(() => board?.entries || [], [board]);

  const publicRanks = useMemo(
    () => (board ? rankEntries(entries, board.higherIsBetter, "publicScore") : {}),
    [board, entries]
  );

  const privateRanks = useMemo(
    () => (board ? rankEntries(entries, board.higherIsBetter, "privateScore") : {}),
    [board, entries]
  );

  const orderedRows = useMemo(() => {
    if (!board) return [];
    const field = isPrivate ? "privateScore" : "publicScore";
    return [...entries].sort((a, b) =>
      board.higherIsBetter ? b[field] - a[field] : a[field] - b[field]
    );
  }, [board, entries, isPrivate]);

  const hoveredEntry = useMemo(
    () => entries.find((item) => item.id === hoveredTeamId) || null,
    [entries, hoveredTeamId]
  );

  if (!board) {
    return (
      <div className={`scoreline-card ${compact ? "is-compact" : ""}`}>
        {emptyState}
      </div>
    );
  }

  const tickDecimals =
    board.id === "f1_macro" ? 3 : board.max - board.min < 2.5 ? 2 : 1;

  return (
    <div className={`scoreline-card ${compact ? "is-compact" : ""}`}>
      <div className="scoreline-card-head">
        <h3 className="scoreline-comp-title">{board.competition}</h3>
        <span className="scoreline-meta-note">
          {board.note} · <strong>{badgeText}</strong>
        </span>
      </div>

      <div className="scoreline-stage" onMouseLeave={() => onHoverTeam(null)}>
        <span className="scoreline-direction-hint">Better →</span>

        <div className="scoreline-gridlines" aria-hidden="true">
          {board.ticks.map((tick, idx) => (
            <div key={`${tick}-${idx}`} className="scoreline-tick">
              <span className="scoreline-tick-label tabular">
                {tick.toFixed(tickDecimals)}
              </span>
            </div>
          ))}
        </div>

        <div className={`scoreline-rail ${isPrivate ? "is-private" : ""}`} />

        {/* Ghost trails connecting public position -> private position */}
        {showLegendPrivate
          ? board.entries.map((entry) => {
              const pubPct = scoreToPercent(entry.publicScore, board);
              const privPct = scoreToPercent(entry.privateScore, board);
              const left = Math.min(pubPct, privPct);
              const width = Math.abs(privPct - pubPct);
              return (
                <div key={`trail-${entry.id}`} aria-hidden="true">
                  <span
                    className={`scoreline-ghost-dot ${isPrivate ? "is-visible" : ""}`}
                    style={{ "--pub-x": `${pubPct}%` }}
                  />
                  <span
                    className={`scoreline-trail ${isPrivate ? "is-visible" : ""}`}
                    style={{
                      "--trail-left": `${left}%`,
                      "--trail-width": `${width}%`,
                    }}
                  />
                </div>
              );
            })
          : null}

        {/* Team markers */}
        {board.entries.map((entry) => {
          const displayScore = isPrivate ? entry.privateScore : entry.publicScore;
          const xPct = scoreToPercent(displayScore, board);
          const isHighlighted = hoveredTeamId === entry.id;

          return (
            <button
              key={entry.id}
              type="button"
              className={`scoreline-dot-btn ${isPrivate ? "is-private" : ""} ${
                entry.isYou ? "is-you" : ""
              } ${isHighlighted ? "is-highlighted" : ""}`}
              style={{
                "--x": `${xPct}%`,
                "--jitter-y": entry.isYou ? "-12px" : `${entry.jitterY}px`,
              }}
              data-cursor="Compare"
              aria-label={`${entry.team}: ${displayScore.toFixed(board.precision)}`}
              onMouseEnter={() => onHoverTeam(entry.id)}
              onFocus={() => onHoverTeam(entry.id)}
            >
              {entry.isYou ? <span className="scoreline-you-tag">You ◆</span> : null}
              <span className="scoreline-dot-core" />
            </button>
          );
        })}

        {/* Dynamic hover tooltip */}
        {hoveredEntry ? (
          <div
            className="scoreline-tooltip"
            style={{
              "--tip-x": `${scoreToPercent(
                isPrivate ? hoveredEntry.privateScore : hoveredEntry.publicScore,
                board
              )}%`,
            }}
          >
            <div className="tooltip-team">{hoveredEntry.team}</div>
            <div className="tooltip-grid tabular">
              <span>
                {isPrivate ? "Private" : "Public"}:{" "}
                <strong>
                  {(isPrivate
                    ? hoveredEntry.privateScore
                    : hoveredEntry.publicScore
                  ).toFixed(board.precision)}
                </strong>
              </span>
              <span>{hoveredEntry.submissions} entries</span>
            </div>
            {isPrivate ? (
              <div className="tooltip-grid tabular">
                <span>Was #{publicRanks[hoveredEntry.id]}</span>
                <span>Now #{privateRanks[hoveredEntry.id]}</span>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="scoreline-legend">
        <span className="legend-item">
          <span className="legend-swatch legend-swatch--public" /> Public score
        </span>
        {showLegendPrivate ? (
          <span className="legend-item">
            <span className="legend-swatch legend-swatch--private" /> Private score (with ghost trail)
          </span>
        ) : null}
        <span className="legend-item">
          <span className="legend-swatch legend-swatch--you" /> Your team
        </span>
      </div>

      <div className="lb-table-wrap">
        <table className="lb-table">
          <thead>
            <tr>
              <th>Rank</th>
              <th>Team</th>
              <th className="is-num">{showLegendPrivate ? "Shake-up" : "Status"}</th>
              <th className="is-num">{isPrivate ? "Private" : "Public"} score</th>
              <th className="is-num">Entries</th>
            </tr>
          </thead>
          <tbody>
            {orderedRows.map((entry, idx) => {
              const currentRank = idx + 1;
              const delta = publicRanks[entry.id] - privateRanks[entry.id];
              const displayScore = isPrivate ? entry.privateScore : entry.publicScore;
              return (
                <tr
                  key={entry.id}
                  className={`lb-row ${entry.isYou ? "is-you" : ""} ${
                    hoveredTeamId === entry.id ? "is-highlighted" : ""
                  }`}
                  onMouseEnter={() => onHoverTeam(entry.id)}
                  onMouseLeave={() => onHoverTeam(null)}
                >
                  <td className="lb-rank tabular">{currentRank}</td>
                  <td>
                    <span className="lb-team-cell">
                      {entry.team}
                      {entry.isYou ? <span className="lb-you-pill">You</span> : null}
                    </span>
                  </td>
                  <td className="is-num tabular">
                    {isPrivate ? (
                      <span
                        className={`delta-badge ${
                          delta > 0 ? "delta-up" : delta < 0 ? "delta-down" : "delta-flat"
                        }`}
                      >
                        {delta > 0 ? `▲ +${delta}` : delta < 0 ? `▼ ${delta}` : "— 0"}
                      </span>
                    ) : (
                      <span className="delta-badge delta-flat">Live</span>
                    )}
                  </td>
                  <td
                    className={`is-num tabular lb-score-val ${
                      isPrivate ? "is-private" : ""
                    }`}
                  >
                    {displayScore.toFixed(board.precision)}
                  </td>
                  <td className="is-num tabular">{entry.submissions}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ============================================================================
   Page 1: Home View (Hero + Showcase Score Line + Datasets + Status Badges)
   ============================================================================ */

function HomeView({ fxEnabled, navigate, requireAuth, showToast }) {
  const [metricKey, setMetricKey] = useState("f1_macro");
  const [phase, setPhase] = useState("public");
  const [hoveredTeamId, setHoveredTeamId] = useState(null);
  const [datasetId, setDatasetId] = useState("clinical");
  const [hoverCell, setHoverCell] = useState({ row: -1, col: -1 });
  const [pipelineIdx, setPipelineIdx] = useState(2);
  const [showFailedPreview, setShowFailedPreview] = useState(false);

  const heroStageRef = useRef(null);

  useEffect(() => {
    if (!fxEnabled || showFailedPreview) return undefined;
    const timer = setInterval(() => {
      setPipelineIdx((prev) => (prev + 1) % PIPELINE_STEPS.length);
    }, 1800);
    return () => clearInterval(timer);
  }, [fxEnabled, showFailedPreview]);

  const showcaseBoard = METRIC_BOARDS[metricKey];
  const isPrivate = phase === "private";
  const metricKeys = Object.keys(METRIC_BOARDS);
  const activeTabIndex = metricKeys.indexOf(metricKey);
  const activeDataset = DATASETS.find((d) => d.id === datasetId) || DATASETS[0];

  const publicRanks = useMemo(
    () => rankEntries(showcaseBoard.entries, showcaseBoard.higherIsBetter, "publicScore"),
    [showcaseBoard]
  );

  const privateRanks = useMemo(
    () => rankEntries(showcaseBoard.entries, showcaseBoard.higherIsBetter, "privateScore"),
    [showcaseBoard]
  );

  const youEntry = useMemo(
    () => showcaseBoard.entries.find((item) => item.isYou) || showcaseBoard.entries[0],
    [showcaseBoard]
  );

  const handleHeroStageMove = (e) => {
    if (!fxEnabled || !heroStageRef.current) return;
    const rect = heroStageRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    heroStageRef.current.style.setProperty("--spot-x", `${(px * 100).toFixed(1)}%`);
    heroStageRef.current.style.setProperty("--spot-y", `${(py * 100).toFixed(1)}%`);
    heroStageRef.current.style.setProperty("--tilt-x", `${((0.5 - py) * 7).toFixed(2)}deg`);
    heroStageRef.current.style.setProperty("--tilt-y", `${((px - 0.5) * 8).toFixed(2)}deg`);
  };

  const handleHeroStageLeave = () => {
    if (!heroStageRef.current) return;
    heroStageRef.current.style.setProperty("--tilt-x", "0deg");
    heroStageRef.current.style.setProperty("--tilt-y", "0deg");
  };

  return (
    <>
      {/* Hero Stage */}
      <section id="top" className="hero">
        <svg
          className="hero-waves"
          viewBox="0 0 1440 720"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            className="hero-wave-path hero-wave-primary"
            d="M-40 60 C 260 540, 620 40, 960 440 S 1340 610, 1480 280"
          />
          <path
            className="hero-wave-path hero-wave-orchid"
            d="M-60 220 C 280 710, 560 120, 910 560 S 1320 680, 1490 420"
          />
          <path
            className="hero-wave-path hero-wave-teal"
            d="M520 -40 C 740 310, 1020 80, 1260 390 S 1420 510, 1490 220"
          />
        </svg>

        <div className="arena-container hero-grid">
          <div>
            <span className="hero-eyebrow">
              <span className="hero-eyebrow-pip" aria-hidden="true" />
              Proving ground · live CSV scoring
            </span>
            <h1 className="hero-title">
              <span className="hero-title-line">Predict sharp.</span>
              <span className="hero-title-line">Watch the</span>
              <span className="hero-title-line">
                <span className="hero-title-accent">shake-up.</span>
              </span>
            </h1>
            <p className="hero-lead">
              Explore active competitions on their own dedicated pages, inspect real Score Line
              leaderboards side by side with submission tools, and preview sample datasets cleanly.
            </p>

            <div className="hero-cta-row">
              <MagneticButton
                className="btn btn-primary"
                magnetic={fxEnabled}
                cursorLabel="Browse"
                onClick={() => navigate("#/competitions")}
              >
                <span className="btn-dot" aria-hidden="true" />
                Browse Competitions
              </MagneticButton>
              <MagneticButton
                className="btn btn-secondary"
                magnetic={fxEnabled}
                cursorLabel="Demo"
                onClick={() => {
                  document.getElementById("score-line")?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                Try Showcase Score Line
              </MagneticButton>
            </div>

            <div className="hero-metrics tabular">
              <div>
                <div className="hero-stat-value">03</div>
                <div className="hero-stat-label">Core metrics</div>
              </div>
              <div>
                <div className="hero-stat-value">02</div>
                <div className="hero-stat-label">Score splits</div>
              </div>
              <div>
                <div className="hero-stat-value">CSV</div>
                <div className="hero-stat-label">Auto-scored</div>
              </div>
            </div>
          </div>

          <div
            ref={heroStageRef}
            className="hero-stage arena-dark-focus"
            data-dark-surface="true"
            data-cursor="Toggle"
            onMouseMove={handleHeroStageMove}
            onMouseLeave={handleHeroStageLeave}
            onClick={() => setPhase((p) => (p === "public" ? "private" : "public"))}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setPhase((p) => (p === "public" ? "private" : "public"));
              }
            }}
          >
            <div className="hero-stage-inner">
              <div className="hero-stage-top">
                <span className="hero-stage-badge">
                  {isPrivate ? "Private · Finalized" : "Public · Sample"}
                </span>
                <span className="hero-stage-meta">{showcaseBoard.label}</span>
              </div>
              <h2 className="hero-stage-title">{showcaseBoard.competition}</h2>
              <p className="hero-stage-sub">Click card to preview the public-to-private glide.</p>

              <div className="mini-axis-wrap">
                <div className="mini-axis-line" />
                {showcaseBoard.entries.map((item) => {
                  const score = isPrivate ? item.privateScore : item.publicScore;
                  const pct = scoreToPercent(score, showcaseBoard);
                  return (
                    <span
                      key={item.id}
                      className={`mini-axis-dot ${isPrivate ? "is-private" : ""} ${
                        item.isYou ? "is-you" : ""
                      }`}
                      style={{ "--x": `${pct}%` }}
                    />
                  );
                })}
                <div className="mini-axis-labels tabular">
                  <span>{showcaseBoard.ticks[0].toFixed(2)}</span>
                  <span>Better →</span>
                  <span>{showcaseBoard.ticks[showcaseBoard.ticks.length - 1].toFixed(2)}</span>
                </div>
              </div>

              <div className="hero-stage-footer">
                <div>
                  <div className="hero-stage-score tabular">
                    {(isPrivate ? youEntry.privateScore : youEntry.publicScore).toFixed(
                      showcaseBoard.precision
                    )}
                  </div>
                  <div className="hero-stage-score-note">
                    {youEntry.team} · Rank #
                    {isPrivate ? privateRanks[youEntry.id] : publicRanks[youEntry.id]}
                  </div>
                </div>
                <span className="footer-electric-pill">
                  {isPrivate ? "Finalized" : "Switch phase"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Centerpiece Showcase (Sample Data Demo) */}
      <section id="score-line" className="arena-section arena-section--surface">
        <div className="arena-container arena-reveal">
          <div className="section-header">
            <div>
              <span className="section-kicker">Interactive showcase · sample data</span>
              <h2 className="section-title">The Score Line</h2>
              <p className="section-sub">
                A standard table hides how tight teams cluster. Plotting every team at its actual
                score keeps better always to the right — even when flipping MAE or RMSE — and
                animates the ranking shake-up when finalized. Live competition leaderboards live on
                each competition&apos;s own page.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => navigate("#/competitions")}
              data-cursor="Open"
            >
              Open live competitions →
            </button>
          </div>

          <div className="scoreline-controls">
            <div
              className="segmented-tabs"
              role="tablist"
              aria-label="Evaluation metric"
              style={{
                "--tab-index": activeTabIndex,
                "--tab-count": metricKeys.length,
              }}
            >
              <span className="segmented-pill-bg" aria-hidden="true" />
              {metricKeys.map((key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={metricKey === key}
                  className={`segmented-tab ${metricKey === key ? "is-active" : ""}`}
                  onClick={() => {
                    setMetricKey(key);
                    setHoveredTeamId(null);
                  }}
                >
                  {METRIC_BOARDS[key].label}
                </button>
              ))}
            </div>

            <div className="phase-switch" role="group" aria-label="Leaderboard split">
              <button
                type="button"
                className={`phase-btn ${!isPrivate ? "is-public-active" : ""}`}
                onClick={() => setPhase("public")}
              >
                <span className="phase-dot" aria-hidden="true" />
                Public board
              </button>
              <button
                type="button"
                className={`phase-btn ${isPrivate ? "is-private-active" : ""}`}
                onClick={() => setPhase("private")}
                data-cursor="Animate"
              >
                <span className="phase-dot" aria-hidden="true" />
                Finalized (Private)
              </button>
            </div>
          </div>

          <ScoreLineCard
            board={showcaseBoard}
            isPrivate={isPrivate}
            badgeText={isPrivate ? "Private split revealed" : "Public 30% split"}
            hoveredTeamId={hoveredTeamId}
            onHoverTeam={setHoveredTeamId}
            showLegendPrivate
          />
        </div>
      </section>

      {/* Dataset Preview Slab */}
      <section id="datasets" className="arena-section">
        <div className="arena-container arena-reveal">
          <div className="section-header">
            <div>
              <span className="section-kicker">Data-first browsing</span>
              <h2 className="section-title">Dataset Preview</h2>
              <p className="section-sub">
                Visitors inspect real rows and column types immediately before reading the
                description. Hover any cell to verify Archivo readability and crosshair alignment.
              </p>
            </div>
          </div>

          <div className="dataset-tabs" role="tablist" aria-label="Sample datasets">
            {DATASETS.map((ds) => (
              <button
                key={ds.id}
                type="button"
                role="tab"
                aria-selected={datasetId === ds.id}
                className={`dataset-tab-btn ${datasetId === ds.id ? "is-active" : ""}`}
                onClick={() => {
                  setDatasetId(ds.id);
                  setHoverCell({ row: -1, col: -1 });
                }}
              >
                {ds.title}
                <span className="dataset-version-tag">{ds.version}</span>
              </button>
            ))}
          </div>

          <div className="dataset-slab" data-cursor="Inspect">
            <div className="dataset-table-scroll">
              <table
                className="dataset-table tabular"
                onMouseLeave={() => setHoverCell({ row: -1, col: -1 })}
              >
                <thead>
                  <tr>
                    {activeDataset.columns.map((col, colIdx) => (
                      <th
                        key={col.key}
                        className={hoverCell.col === colIdx ? "is-hover-col" : ""}
                      >
                        {col.key}
                        <span className="dataset-type-tag">{col.type}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {activeDataset.sampleRows.map((row, rowIdx) => (
                    <tr
                      key={`row-${rowIdx}`}
                      className={hoverCell.row === rowIdx ? "is-hover-row" : ""}
                    >
                      {activeDataset.columns.map((col, colIdx) => {
                        const isCol = hoverCell.col === colIdx;
                        const isExact = isCol && hoverCell.row === rowIdx;
                        return (
                          <td
                            key={col.key}
                            className={`${isCol ? "is-hover-col" : ""} ${
                              isExact ? "is-hover-cell" : ""
                            }`}
                            onMouseEnter={() => setHoverCell({ row: rowIdx, col: colIdx })}
                          >
                            {row[col.key]}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="dataset-meta-footer">
              <div>
                <h3 className="dataset-title">{activeDataset.title}</h3>
                <p className="dataset-desc">{activeDataset.description}</p>
                <div className="dataset-stats tabular">
                  <span>
                    Rows: <strong>{activeDataset.rows}</strong>
                  </span>
                  <span>
                    Size: <strong>{activeDataset.size}</strong>
                  </span>
                  <span>
                    License: <strong>{activeDataset.license}</strong>
                  </span>
                </div>
              </div>

              <MagneticButton
                className="btn btn-primary"
                magnetic={fxEnabled}
                cursorLabel="Download"
                onClick={() =>
                  requireAuth(
                    `Sign in to download ${activeDataset.fileName}.`,
                    () => showToast(`Mock download started: ${activeDataset.fileName}`)
                  )
                }
              >
                Download CSV
              </MagneticButton>
            </div>
          </div>
        </div>
      </section>

      {/* Cosmetic Status Strip */}
      <section className="arena-section arena-section--surface">
        <div className="arena-container arena-reveal">
          <div className="section-header">
            <div>
              <span className="section-kicker">Micro-motion preview</span>
              <h2 className="section-title">Status Badges</h2>
              <p className="section-sub">
                Purely cosmetic state strip showing how pending pulses, completion badges, and the
                crimson error token behave side by side.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowFailedPreview((v) => !v)}
            >
              {showFailedPreview ? "Resume happy path" : "Preview error badge"}
            </button>
          </div>

          <div className="status-strip-card">
            <div className="status-track">
              {PIPELINE_STEPS.map((step, i) => {
                const isDone = !showFailedPreview && i < pipelineIdx;
                const isCurrent = !showFailedPreview && i === pipelineIdx;
                return (
                  <div key={step.key} className="legend-item">
                    <span
                      className={`status-chip ${isCurrent ? "is-current" : ""} ${
                        isDone ? "is-done" : ""
                      }`}
                    >
                      {isCurrent && step.key !== "scored" ? (
                        <span className="status-spinner" aria-hidden="true" />
                      ) : null}
                      {step.label}
                    </span>
                    {i < PIPELINE_STEPS.length - 1 ? (
                      <span className="status-arrow" aria-hidden="true">
                        →
                      </span>
                    ) : null}
                  </div>
                );
              })}

              {showFailedPreview ? (
                <span className="status-chip is-error-state">
                  Failed · Unknown label &ldquo;class_9&rdquo;
                </span>
              ) : null}
            </div>
            <span className="comp-deadline">Mock UI states only</span>
          </div>
        </div>
      </section>
    </>
  );
}

/* ============================================================================
   Page 2: Dedicated Competitions Directory (#/competitions)
   ============================================================================ */

function CompetitionsView({ compState, onRetry, onOpenComp }) {
  return (
    <main className="page-shell page-enter">
      <div className="arena-container">
        <div className="section-header">
          <div>
            <span className="section-kicker">ScoreFlow directory</span>
            <h1 className="section-title">Active Competitions</h1>
            <p className="section-sub">
              Pick a competition to open its dedicated live Score Line leaderboard alongside the
              data download and CSV submission panel.
            </p>
          </div>
          {compState.status === "ready" ? (
            <span className="count-pill tabular">
              {compState.items.length}{" "}
              {compState.items.length === 1 ? "competition" : "competitions"}
            </span>
          ) : null}
        </div>

        {compState.status === "loading" ? (
          <div className="page-state-card">
            <span className="status-spinner status-spinner--brand" aria-hidden="true" />
            <span>Loading competitions from ScoreFlow API…</span>
          </div>
        ) : compState.status === "error" ? (
          <div className="page-state-card is-error">
            <div>
              <strong>Could not load competitions</strong>
              <p className="page-state-copy">
                {compState.error || "Make sure Arena.Api is running on localhost:5114."}
              </p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
              Retry
            </button>
          </div>
        ) : compState.items.length === 0 ? (
          <div className="page-state-card">
            <div>
              <strong>No competitions published yet</strong>
              <p className="page-state-copy">
                Once competitions are created in the backend, they will appear here.
              </p>
            </div>
          </div>
        ) : (
          <div className="comp-list">
            {compState.items.map((comp) => (
              <button
                key={comp.id}
                type="button"
                className="comp-row"
                onClick={() => onOpenComp(comp)}
                data-cursor="Open"
              >
                <span className="comp-index tabular">{comp.index}</span>
                <div className="comp-title-group">
                  <h2 className="comp-name">{comp.title}</h2>
                  <p className="comp-brief">{comp.brief}</p>
                </div>
                <div className="comp-meta">
                  <span
                    className={`metric-pill ${
                      comp.higherIsBetter ? "" : "metric-pill--orchid"
                    }`}
                  >
                    {comp.metric}
                  </span>
                  <span className="comp-deadline">{comp.deadline}</span>
                </div>
                <div className="comp-spark" aria-hidden="true">
                  <div className="comp-spark-track">
                    {comp.spark.map((pos, i) => (
                      <span
                        key={`${comp.id}-sp-${i}`}
                        className={`comp-spark-dot ${i === comp.spark.length - 1 ? "is-lead" : ""}`}
                        style={{ "--x": `${pos}%` }}
                      />
                    ))}
                  </div>
                  <span className="comp-spark-caption tabular">{comp.status}</span>
                </div>
                <span className="comp-arrow" aria-hidden="true">
                  →
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

/* ============================================================================
   Page 3: Dedicated Competition Detail (#/competitions/<slug>)
   Live Score Line + Sticky Non-Blocking Side Panel
   ============================================================================ */

function CompetitionDetailView({
  slug,
  initialCard,
  mockUser,
  fxEnabled,
  panelOpen,
  onTogglePanel,
  onBack,
  requireAuth,
  showToast,
}) {
  const [detailState, setDetailState] = useState({
    slug: null,
    status: "loading",
    data: null,
    error: "",
  });
  const [liveState, setLiveState] = useState({
    slug: null,
    status: "loading",
    items: [],
  });
  const [mySubs, setMySubs] = useState({ slug: null, items: [] });
  const [subRefreshTick, setSubRefreshTick] = useState(0);
  const [downloadingId, setDownloadingId] = useState(null);
  const [boardMode, setBoardMode] = useState("live");
  const [showcaseMetric, setShowcaseMetric] = useState("mae");
  const [showcasePhase, setShowcasePhase] = useState("public");
  const [hoveredTeamId, setHoveredTeamId] = useState(null);

  const fileInputRef = useRef(null);
  const myName = mockUser?.name;

  // Fetch full competition details for this slug
  useEffect(() => {
    let alive = true;
    api
      .competition(slug)
      .then((d) => {
        if (alive) setDetailState({ slug, status: "ready", data: d, error: "" });
      })
      .catch((err) => {
        if (alive)
          setDetailState({
            slug,
            status: "error",
            data: null,
            error: err?.message || "Could not load competition details.",
          });
      });
    return () => {
      alive = false;
    };
  }, [slug]);

  // Poll live leaderboard strictly for this slug
  useEffect(() => {
    let alive = true;
    const load = () =>
      api
        .leaderboard(slug)
        .then((r) => {
          if (alive) {
            setLiveState({
              slug,
              status: "ready",
              items: Array.isArray(r?.items) ? r.items : [],
            });
          }
        })
        .catch(() => {
          if (alive) {
            setLiveState((prev) =>
              prev.slug === slug ? prev : { slug, status: "error", items: [] }
            );
          }
        });
    load();
    const t = setInterval(load, 4000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [slug]);

  // Poll signed-in user's submissions strictly for this slug
  useEffect(() => {
    if (!myName) return undefined;
    let alive = true;
    const load = () =>
      api
        .mySubmissions(slug)
        .then((items) => {
          if (alive) setMySubs({ slug, items: Array.isArray(items) ? items : [] });
        })
        .catch(() => {
          if (alive) setMySubs({ slug, items: [] });
        });
    load();
    const t = setInterval(load, 2000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [slug, myName, subRefreshTick]);

  const currentDetail =
    detailState.slug === slug
      ? detailState
      : { slug, status: "loading", data: null, error: "" };

  const currentLive =
    liveState.slug === slug
      ? liveState
      : { slug, status: "loading", items: [] };

  const visibleSubs = myName && mySubs.slug === slug ? mySubs.items : [];

  const comp = useMemo(() => {
    const base =
      initialCard ||
      (currentDetail.data
        ? toCard(currentDetail.data, 0)
        : {
            id: slug,
            slug,
            index: "01",
            title: slug,
            host: "",
            brief: "",
            status: "Open",
            metric: "MAE",
            higherIsBetter: false,
            deadline: "",
            csvFormat: "id,target\n1,0\n2,0\n3,0",
            rules: [],
            trainFile: null,
            testFile: null,
          });
    if (!currentDetail.data) return base;
    const d = currentDetail.data;
    const files = Array.isArray(d.files) ? d.files : [];
    const findFile = (kind) =>
      files.find(
        (f) =>
          f &&
          f.id != null &&
          f.id !== "" &&
          String(f.kind || "").toLowerCase() === kind.toLowerCase()
      ) || null;
    return {
      ...base,
      title: d.title || base.title,
      host: d.host || base.host,
      status: d.status || base.status,
      deadline: d.endsAt ? deadlineLabel(d.endsAt, d.status || base.status) : base.deadline,
      brief: d.description ?? base.brief,
      rules:
        typeof d.rules === "string"
          ? d.rules
              .split("\n")
              .map((x) => x.trim())
              .filter(Boolean)
          : [],
      trainFile: findFile("Train"),
      testFile: findFile("Test"),
    };
  }, [initialCard, currentDetail.data, slug]);

  const liveBoard = useMemo(
    () =>
      currentLive.status === "ready" && currentLive.items.length > 0
        ? boardFromApi(comp.title, currentLive.items, myName)
        : null,
    [currentLive.status, currentLive.items, comp.title, myName]
  );

  const isShowcase = boardMode === "showcase";
  const activeBoard = isShowcase ? METRIC_BOARDS[showcaseMetric] : liveBoard;
  const isPrivate = isShowcase && showcasePhase === "private";
  const metricKeys = Object.keys(METRIC_BOARDS);

  const handleFilePicked = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      await api.submit(slug, file);
      showToast("Uploaded. Queued for scoring.");
      setSubRefreshTick((n) => n + 1);
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleDownload = async (file, fallbackName) => {
    if (!file || downloadingId != null) return;
    setDownloadingId(file.id);
    try {
      const savedAs = await downloadCompetitionFile(slug, file, fallbackName);
      showToast(`Downloaded ${savedAs}`);
    } catch (err) {
      showToast(err.message);
    } finally {
      setDownloadingId(null);
    }
  };

  const downloadItems = [
    { kind: "Train", file: comp.trainFile, fallbackName: "train.csv", label: "Train data" },
    { kind: "Test", file: comp.testFile, fallbackName: "test.csv", label: "Test data" },
  ];

  if (currentDetail.status === "error" && !initialCard) {
    return (
      <main className="page-shell page-enter">
        <div className="arena-container">
          <button type="button" className="back-link" onClick={onBack}>
            ← All competitions
          </button>
          <div className="page-state-card is-error">
            <div>
              <strong>Competition not found</strong>
              <p className="page-state-copy">{currentDetail.error}</p>
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={onBack}>
              Back to directory
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="page-shell page-enter">
      <div className="arena-container arena-container--wide">
        <header className="comp-detail-header">
          <div className="comp-detail-header-main">
            <button type="button" className="back-link" onClick={onBack} data-cursor="Back">
              ← All competitions
            </button>

            <div className="comp-detail-badges">
              <span
                className={`metric-pill ${comp.higherIsBetter ? "" : "metric-pill--orchid"}`}
              >
                {comp.metric}
              </span>
              <span className="comp-status-pill">{comp.status}</span>
              {comp.deadline ? <span className="comp-deadline">{comp.deadline}</span> : null}
            </div>

            <h1 className="comp-detail-title">{comp.title}</h1>
            {comp.host ? <p className="comp-detail-host">Hosted by {comp.host}</p> : null}
          </div>

          <div className="comp-detail-actions">
            <button
              type="button"
              className={`btn ${panelOpen ? "btn-secondary" : "btn-primary"} btn-sm`}
              onClick={onTogglePanel}
              aria-expanded={panelOpen}
              aria-controls="comp-side-panel"
              data-cursor={panelOpen ? "Hide" : "Open"}
            >
              {panelOpen ? "Hide data & submit" : "Open data & submit"}
            </button>
          </div>
        </header>

        <div className={`comp-workspace ${panelOpen ? "" : "is-panel-closed"}`}>
          {/* Left column: live Score Line & leaderboard (never blurred or covered) */}
          <div className="comp-board-col">
            <div className="comp-board-toolbar">
              <div className="comp-board-label">
                {isShowcase ? (
                  <span className="comp-mode-pill is-sample">Preview · Sample data</span>
                ) : (
                  <span className="comp-mode-pill is-live">
                    <span className="live-dot" aria-hidden="true" />
                    Live leaderboard
                  </span>
                )}
              </div>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setHoveredTeamId(null);
                  setBoardMode((m) => (m === "live" ? "showcase" : "live"));
                }}
              >
                {isShowcase ? "Back to live leaderboard" : "Preview with sample data"}
              </button>
            </div>

            {isShowcase ? (
              <div className="scoreline-controls">
                <div
                  className="segmented-tabs"
                  role="tablist"
                  aria-label="Preview metric"
                  style={{
                    "--tab-index": metricKeys.indexOf(showcaseMetric),
                    "--tab-count": metricKeys.length,
                  }}
                >
                  <span className="segmented-pill-bg" aria-hidden="true" />
                  {metricKeys.map((key) => (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={showcaseMetric === key}
                      className={`segmented-tab ${showcaseMetric === key ? "is-active" : ""}`}
                      onClick={() => {
                        setShowcaseMetric(key);
                        setHoveredTeamId(null);
                      }}
                    >
                      {METRIC_BOARDS[key].label}
                    </button>
                  ))}
                </div>

                <div className="phase-switch" role="group" aria-label="Leaderboard split">
                  <button
                    type="button"
                    className={`phase-btn ${!isPrivate ? "is-public-active" : ""}`}
                    onClick={() => setShowcasePhase("public")}
                  >
                    <span className="phase-dot" aria-hidden="true" />
                    Public
                  </button>
                  <button
                    type="button"
                    className={`phase-btn ${isPrivate ? "is-private-active" : ""}`}
                    onClick={() => setShowcasePhase("private")}
                  >
                    <span className="phase-dot" aria-hidden="true" />
                    Finalized
                  </button>
                </div>
              </div>
            ) : null}

            <ScoreLineCard
              board={activeBoard}
              isPrivate={isPrivate}
              badgeText={
                isShowcase
                  ? isPrivate
                    ? "Sample private split"
                    : "Sample public split"
                  : "Live from the ScoreFlow API"
              }
              hoveredTeamId={hoveredTeamId}
              onHoverTeam={setHoveredTeamId}
              compact
              showLegendPrivate={isShowcase}
              emptyState={
                <div className="scoreline-empty">
                  {currentLive.status === "loading" ? (
                    <>
                      <span className="status-spinner status-spinner--brand" aria-hidden="true" />
                      <h3 className="scoreline-empty-title">Loading live leaderboard…</h3>
                    </>
                  ) : currentLive.status === "error" ? (
                    <>
                      <h3 className="scoreline-empty-title">Could not load leaderboard</h3>
                      <p className="scoreline-empty-copy">
                        Check that Arena.Api is running. We&apos;ll keep retrying automatically.
                      </p>
                    </>
                  ) : (
                    <>
                      <h3 className="scoreline-empty-title">No scored submissions yet</h3>
                      <p className="scoreline-empty-copy">
                        Download the dataset and upload your first prediction CSV from the panel
                        {panelOpen ? " on the side" : " above"} to appear on this Score Line.
                      </p>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setBoardMode("showcase")}
                      >
                        Preview Score Line with sample data
                      </button>
                    </>
                  )}
                </div>
              }
            />
          </div>

          {/* Right column: docked sticky Data & Submit side panel (no blur / no backdrop) */}
          <aside
            id="comp-side-panel"
            className="comp-side-slot"
            aria-label="Competition data and submission panel"
            aria-hidden={!panelOpen}
          >
            <div className="comp-side-panel">
              <div className="comp-side-head">
                <div>
                  <span className="drawer-block-title">Workspace</span>
                  <h2 className="comp-side-title">Data &amp; Submit</h2>
                </div>
                <button
                  type="button"
                  className="icon-close-btn"
                  onClick={onTogglePanel}
                  aria-label="Hide side panel"
                >
                  ×
                </button>
              </div>

              <div className="drawer-actions comp-side-actions">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv"
                  hidden
                  onChange={handleFilePicked}
                />
                <MagneticButton
                  className="btn btn-primary"
                  magnetic={fxEnabled}
                  cursorLabel="Upload"
                  onClick={() =>
                    requireAuth("Sign in to submit predictions.", () =>
                      fileInputRef.current?.click()
                    )
                  }
                >
                  Upload predictions (CSV)
                </MagneticButton>

                {downloadItems.map(({ kind, file, fallbackName, label }) => {
                  const isLoading = currentDetail.status === "loading";
                  const isDownloading = Boolean(file) && downloadingId === file.id;
                  const isMissing = currentDetail.status === "ready" && !file;
                  const isDisabled = !file || downloadingId != null;
                  const displayName = file?.fileName || fallbackName;

                  return (
                    <div key={kind} className="download-group">
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={isDisabled}
                        onClick={() =>
                          requireAuth(`Sign in to download ${displayName}.`, () =>
                            handleDownload(file, fallbackName)
                          )
                        }
                      >
                        {isLoading
                          ? `Loading ${fallbackName}…`
                          : isDownloading
                            ? `Downloading ${displayName}…`
                            : !file
                              ? `${label} unavailable`
                              : `Download ${displayName}`}
                      </button>
                      {isMissing ? (
                        <p className="download-hint">
                          No {fallbackName} uploaded for this competition yet.
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              {currentDetail.status === "error" && initialCard ? (
                <p className="panel-note is-warn">
                  Full competition details could not be loaded; showing summary info.
                </p>
              ) : null}

              {comp.brief ? (
                <p className="comp-side-desc">{comp.brief}</p>
              ) : currentDetail.status === "loading" ? (
                <p className="comp-side-desc">Loading description…</p>
              ) : null}

              <div className="drawer-info-block">
                <h3 className="drawer-block-title">Expected submission format</h3>
                <pre className="drawer-code">{comp.csvFormat}</pre>
              </div>

              <div className="drawer-info-block">
                <h3 className="drawer-block-title">Competition rules</h3>
                {comp.rules.length > 0 ? (
                  <ul className="drawer-rules-list">
                    {comp.rules.map((rule) => (
                      <li key={rule}>{rule}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="panel-note">
                    {currentDetail.status === "loading"
                      ? "Loading rules…"
                      : "No additional rules published yet."}
                  </p>
                )}
              </div>

              <div className="drawer-info-block">
                <h3 className="drawer-block-title">My submissions</h3>
                {!mockUser ? (
                  <p className="panel-note">Sign in to track your queued and scored CSV entries.</p>
                ) : visibleSubs.length === 0 ? (
                  <p className="panel-note">No submissions yet for this competition.</p>
                ) : (
                  <ul className="sub-list">
                    {visibleSubs.map((sub) => (
                      <li key={sub.id} className="sub-item">
                        <div className="sub-item-top">
                          <span className={`sub-status ${submissionToneClass(sub.status)}`}>
                            {sub.status}
                          </span>
                          <span className="sub-time tabular">
                            {new Date(sub.createdAt).toLocaleTimeString()}
                          </span>
                        </div>
                        {sub.score != null ? (
                          <div className="sub-score tabular">MAE {sub.score.toFixed(3)}</div>
                        ) : null}
                        {sub.error ? <div className="sub-error">{sub.error}</div> : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}

/* ============================================================================
   Main Application Shell
   ============================================================================ */

export default function ArenaShowcase() {
  const [fxEnabled, setFxEnabled] = useState(true);
  const [canHoverPointer, setCanHoverPointer] = useState(true);
  const [isScrolled, setIsScrolled] = useState(false);

  // Hash router state
  const [route, setRoute] = useState(() => parseHashRoute(window.location.hash));
  const pendingScrollRef = useRef(null);

  // Side panel state for competition detail workspace (starts open on desktop)
  const [panelOpen, setPanelOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth > 1024 : true
  );

  // Competitions directory state
  const [compState, setCompState] = useState({
    status: "loading",
    items: [],
    error: "",
  });

  // Auth & non-blocking prompt
  const [mockUser, setMockUser] = useState(null);
  const [promptDismissed, setPromptDismissed] = useState(() => {
    try {
      return window.localStorage.getItem(PROMPT_DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [authModal, setAuthModal] = useState({
    open: false,
    mode: "login",
    reason: "",
    pendingAction: null,
  });
  const [authForm, setAuthForm] = useState({ username: "", email: "", password: "" });
  const [authError, setAuthError] = useState("");

  // Footer spotlight
  const footerRef = useRef(null);

  // Toast
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  }, []);

  const navigate = useCallback((hash, opts = {}) => {
    const nextHash = hash.startsWith("#") ? hash : `#${hash}`;
    if (window.location.hash === nextHash) {
      if (opts.scrollToId) {
        document.getElementById(opts.scrollToId)?.scrollIntoView({ behavior: "smooth" });
      } else {
        window.scrollTo({ top: 0, behavior: "auto" });
      }
      return;
    }
    pendingScrollRef.current = opts.scrollToId || null;
    window.location.hash = nextHash;
  }, []);

  // Sync hash changes
  useEffect(() => {
    const syncRoute = () => setRoute(parseHashRoute(window.location.hash));
    window.addEventListener("hashchange", syncRoute);
    return () => window.removeEventListener("hashchange", syncRoute);
  }, []);

  // Scroll behavior and reveal observer on route changes
  useEffect(() => {
    const targetId = pendingScrollRef.current;
    pendingScrollRef.current = null;

    if (targetId) {
      requestAnimationFrame(() => {
        document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth" });
      });
    } else {
      window.scrollTo({ top: 0, behavior: "auto" });
    }

    const nodes = document.querySelectorAll(".arena-reveal");
    if (!nodes.length) return undefined;
    if (!("IntersectionObserver" in window)) {
      nodes.forEach((n) => n.classList.add("is-visible"));
      return undefined;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1 }
    );
    nodes.forEach((n) => obs.observe(n));
    return () => obs.disconnect();
  }, [route.page, route.slug]);

  // Detect coarse pointer / touch screens
  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const sync = () => setCanHoverPointer(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Scroll listener for navbar frosting
  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Escape key closes auth modal (keeps docked side panel open)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setAuthModal((prev) => ({ ...prev, open: false }));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Initial auth check
  useEffect(() => {
    api
      .me()
      .then((u) => setMockUser({ name: u.username, roles: u.roles }))
      .catch(() => {});
  }, []);

  // Load competitions directory
  const loadCompetitions = useCallback(() => {
    api
      .competitions()
      .then((r) => {
        const items = Array.isArray(r?.items) ? r.items.map(toCard) : [];
        setCompState({ status: "ready", items, error: "" });
      })
      .catch((err) => {
        setCompState({
          status: "error",
          items: [],
          error: err?.message || "Failed to fetch competitions.",
        });
      });
  }, []);

  useEffect(() => {
    loadCompetitions();
  }, [loadCompetitions]);

  const handleDismissPrompt = () => {
    setPromptDismissed(true);
    try {
      window.localStorage.setItem(PROMPT_DISMISS_KEY, "1");
    } catch {
      /* ignore storage errors */
    }
  };

  const handleRestorePrompt = () => {
    setPromptDismissed(false);
    try {
      window.localStorage.removeItem(PROMPT_DISMISS_KEY);
    } catch {
      /* ignore */
    }
  };

  const requireAuth = useCallback(
    (reason, pendingAction) => {
      if (mockUser) {
        pendingAction?.();
        return;
      }
      setAuthModal({ open: true, mode: "login", reason, pendingAction });
    },
    [mockUser]
  );

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError("");
    try {
      const user =
        authModal.mode === "login"
          ? await api.login(authForm.email, authForm.password)
          : await api.register(authForm.username, authForm.email, authForm.password);
      setMockUser({ name: user.username, roles: user.roles });
      const action = authModal.pendingAction;
      setAuthModal({ open: false, mode: "login", reason: "", pendingAction: null });
      handleDismissPrompt();
      showToast(`Signed in as ${user.username}`);
      if (action) action();
    } catch (err) {
      setAuthError(err.message);
    }
  };

  const handleFooterMove = (e) => {
    if (!fxEnabled || !footerRef.current) return;
    const rect = footerRef.current.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * 100;
    const py = ((e.clientY - rect.top) / rect.height) * 100;
    footerRef.current.style.setProperty("--spot-x", `${px.toFixed(1)}%`);
    footerRef.current.style.setProperty("--spot-y", `${py.toFixed(1)}%`);
  };

  const selectedInitialCard = useMemo(
    () =>
      route.slug
        ? compState.items.find((c) => c.slug === route.slug) || null
        : null,
    [compState.items, route.slug]
  );

  const customCursorActive = fxEnabled && canHoverPointer;
  const showCornerPrompt =
    !mockUser &&
    !promptDismissed &&
    !(route.page === "competition-detail" && panelOpen);

  return (
    <div
      className={`arena-root ${customCursorActive ? "arena-custom-cursor" : ""} ${
        fxEnabled ? "" : "arena-calm"
      }`}
    >
      <CustomCursor enabled={customCursorActive} />

      {/* 1. Floating Navigation Bar */}
      <div className="arena-nav-wrap">
        <header className={`arena-nav ${isScrolled ? "is-scrolled" : ""}`}>
          <button
            type="button"
            className="nav-brand"
            data-cursor="Home"
            onClick={() => navigate("#/")}
          >
            <span className="nav-brand-mark" aria-hidden="true">
              <svg width="26" height="26" viewBox="0 0 28 28" fill="none">
                <path
                  d="M4 22C7.5 11 11.5 6 14 6C16.5 6 20.5 11 24 22"
                  stroke="#4D277C"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <circle cx="14" cy="14" r="3" fill="#5CB9AA" />
                <circle cx="21" cy="9" r="2.2" fill="#BA5EA0" />
              </svg>
            </span>
            ScoreFlow
          </button>

          <nav className="nav-links" aria-label="Primary navigation">
            <button
              type="button"
              className={`nav-link ${route.page === "home" ? "is-active" : ""}`}
              data-cursor="Home"
              onClick={() => navigate("#/")}
            >
              Home
            </button>
            <button
              type="button"
              className={`nav-link ${
                route.page === "competitions" || route.page === "competition-detail"
                  ? "is-active"
                  : ""
              }`}
              data-cursor="Explore"
              onClick={() => navigate("#/competitions")}
            >
              Competitions
            </button>
            <button
              type="button"
              className="nav-link"
              data-cursor="Jump"
              onClick={() => navigate("#/", { scrollToId: "datasets" })}
            >
              Datasets
            </button>
          </nav>

          <div className="nav-actions">
            <button
              type="button"
              className={`fx-toggle ${fxEnabled ? "is-on" : ""}`}
              onClick={() => setFxEnabled((v) => !v)}
              aria-pressed={fxEnabled}
              data-cursor={fxEnabled ? "Calm" : "Motion"}
            >
              <span className="fx-indicator" aria-hidden="true" />
              {fxEnabled ? "FX ON" : "CALM"}
            </button>

            {mockUser ? (
              <button
                type="button"
                className="auth-user-pill"
                onClick={() => {
                  setMockUser(null);
                  api.logout().catch(() => {});
                  showToast("Signed out");
                }}
                data-cursor="Sign out"
              >
                <span className="auth-avatar">{mockUser.name.slice(0, 1).toUpperCase()}</span>
                {mockUser.name}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    setAuthModal({
                      open: true,
                      mode: "login",
                      reason: "Sign in to join competitions, submit CSVs, or download datasets.",
                      pendingAction: null,
                    })
                  }
                >
                  Sign in
                </button>
                <MagneticButton
                  className="btn btn-primary btn-sm"
                  magnetic={fxEnabled}
                  cursorLabel="Join"
                  onClick={() =>
                    setAuthModal({
                      open: true,
                      mode: "register",
                      reason: "Create a free account to submit predictions and track scores.",
                      pendingAction: null,
                    })
                  }
                >
                  <span className="btn-dot" aria-hidden="true" />
                  Join ScoreFlow
                </MagneticButton>
              </>
            )}
          </div>
        </header>
      </div>

      {/* 2. Active Page View */}
      {route.page === "competitions" ? (
        <CompetitionsView
          compState={compState}
          onRetry={() => {
            setCompState({ status: "loading", items: [], error: "" });
            loadCompetitions();
          }}
          onOpenComp={(comp) =>
            navigate(`#/competitions/${encodeURIComponent(comp.slug)}`)
          }
        />
      ) : route.page === "competition-detail" ? (
        <CompetitionDetailView
          key={route.slug}
          slug={route.slug}
          initialCard={selectedInitialCard}
          mockUser={mockUser}
          fxEnabled={fxEnabled}
          panelOpen={panelOpen}
          onTogglePanel={() => setPanelOpen((v) => !v)}
          onBack={() => navigate("#/competitions")}
          requireAuth={requireAuth}
          showToast={showToast}
        />
      ) : (
        <HomeView
          fxEnabled={fxEnabled}
          navigate={navigate}
          requireAuth={requireAuth}
          showToast={showToast}
        />
      )}

      {/* 3. Dark Violet Spotlight Footer */}
      <footer
        ref={footerRef}
        className="arena-footer arena-dark-focus"
        data-dark-surface="true"
        onMouseMove={handleFooterMove}
      >
        <div className="arena-container footer-inner">
          <div className="footer-top">
            <div>
              <h2 className="footer-wordmark">ScoreFlow</h2>
              <p className="footer-tagline">
                Local competition platform wired to ASP.NET Core, PostgreSQL, and live CSV
                scoring.
              </p>
              <span className="footer-electric-pill">
                <span className="fx-indicator" aria-hidden="true" />
                Live ScoreFlow Build
              </span>
            </div>

            <div>
              <h3 className="footer-col-title">Pages</h3>
              <ul className="footer-link-list">
                <li>
                  <button type="button" className="footer-link" onClick={() => navigate("#/")}>
                    Home
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="footer-link"
                    onClick={() => navigate("#/competitions")}
                  >
                    Competitions
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="footer-link"
                    onClick={() => navigate("#/", { scrollToId: "datasets" })}
                  >
                    Datasets
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="footer-col-title">Showcase</h3>
              <ul className="footer-link-list">
                <li>
                  <button
                    type="button"
                    className="footer-link"
                    onClick={() => navigate("#/", { scrollToId: "score-line" })}
                  >
                    Score Line demo
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="footer-link"
                    onClick={() => setFxEnabled((v) => !v)}
                  >
                    Toggle FX ({fxEnabled ? "ON" : "CALM"})
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="footer-col-title">Controls</h3>
              <ul className="footer-link-list">
                <li>
                  <button type="button" className="footer-link" onClick={handleRestorePrompt}>
                    Show corner prompt
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    className="footer-link"
                    onClick={() => navigate("#/competitions")}
                  >
                    Browse competitions
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="footer-bottom">
            <span>ScoreFlow competition platform · AINS Edition V</span>
            <span>Clash Display + Archivo · Reduced-motion safe</span>
          </div>
        </div>
      </footer>

      {/* 4. Non-Blocking Corner Sign-In Prompt */}
      {showCornerPrompt ? (
        <aside className="corner-prompt" aria-label="Sign in suggestion">
          <h3 className="corner-prompt-title">Sign in now, or browse later.</h3>
          <p className="corner-prompt-copy">
            Preview every competition, Score Line, and dataset sample freely. Sign in only when you
            upload or download.
          </p>
          <div className="corner-prompt-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                setAuthModal({
                  open: true,
                  mode: "login",
                  reason: "Welcome back — sign in to your ScoreFlow account.",
                  pendingAction: null,
                })
              }
            >
              Sign in
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                setAuthModal({
                  open: true,
                  mode: "register",
                  reason: "Create a player account to unlock submissions and downloads.",
                  pendingAction: null,
                })
              }
            >
              Create account
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleDismissPrompt}
            >
              Keep browsing
            </button>
          </div>
        </aside>
      ) : null}

      {/* 5. Contextual Auth Modal */}
      {authModal.open ? (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Account sign in"
          onClick={() => setAuthModal((prev) => ({ ...prev, open: false }))}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <h2 className="modal-title">
                  {authModal.mode === "login" ? "Sign in" : "Create account"}
                </h2>
                <p className="modal-reason">{authModal.reason}</p>
              </div>
              <button
                type="button"
                className="icon-close-btn"
                onClick={() => setAuthModal((prev) => ({ ...prev, open: false }))}
                aria-label="Close sign in dialog"
              >
                ×
              </button>
            </div>

            <div className="modal-mode-tabs">
              <button
                type="button"
                className={`modal-tab ${authModal.mode === "login" ? "is-active" : ""}`}
                onClick={() => {
                  setAuthError("");
                  setAuthModal((prev) => ({ ...prev, mode: "login" }));
                }}
              >
                Sign in
              </button>
              <button
                type="button"
                className={`modal-tab ${authModal.mode === "register" ? "is-active" : ""}`}
                onClick={() => {
                  setAuthError("");
                  setAuthModal((prev) => ({ ...prev, mode: "register" }));
                }}
              >
                Create account
              </button>
            </div>

            <form onSubmit={handleAuthSubmit}>
              {authModal.mode === "register" ? (
                <div className="field-group">
                  <label htmlFor="auth-username" className="field-label">
                    Username
                  </label>
                  <input
                    id="auth-username"
                    type="text"
                    className="field-input"
                    placeholder="solstice_lab"
                    value={authForm.username}
                    onChange={(e) =>
                      setAuthForm((prev) => ({ ...prev, username: e.target.value }))
                    }
                  />
                </div>
              ) : null}

              <div className="field-group">
                <label htmlFor="auth-email" className="field-label">
                  Email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  className="field-input"
                  placeholder="you@example.com"
                  required
                  value={authForm.email}
                  onChange={(e) => setAuthForm((prev) => ({ ...prev, email: e.target.value }))}
                />
              </div>

              <div className="field-group">
                <label htmlFor="auth-password" className="field-label">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  className="field-input"
                  placeholder="••••••••"
                  required
                  value={authForm.password}
                  onChange={(e) =>
                    setAuthForm((prev) => ({ ...prev, password: e.target.value }))
                  }
                />
              </div>

              {authError ? (
                <p className="modal-note modal-error" role="alert">
                  {authError}
                </p>
              ) : null}

              <button type="submit" className="btn btn-primary modal-submit">
                {authModal.mode === "login" ? "Sign in" : "Create account"}
              </button>
            </form>

            <p className="modal-note">
              Passwords are hashed server-side with ASP.NET Core Identity.
            </p>
          </div>
        </div>
      ) : null}

      {/* 6. Toast */}
      {toast ? (
        <div className="arena-toast" role="status" aria-live="polite">
          <span className="arena-toast-dot" aria-hidden="true" />
          {toast}
        </div>
      ) : null}
    </div>
  );
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <ArenaShowcase />
  </StrictMode>
);