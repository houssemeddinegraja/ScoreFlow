import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./app.css";

/* ============================================================================
   Mock showcase data (purely frontend — zero backend calls)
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

const COMPETITIONS = [
  {
    id: "med-crop",
    index: "01",
    title: "Mediterranean Crop Health",
    brief: "Classify olive and citrus leaf imagery embeddings across 5 blight stages.",
    metric: "F1 macro",
    higherIsBetter: true,
    deadline: "Closes in 12 days",
    teams: 184,
    fileName: "crop_health_train.csv (248 MB)",
    spark: [22, 39, 46, 58, 66, 79, 91],
    csvFormat: "id,target\nimg_0001,2\nimg_0002,0\nimg_0003,4",
    rules: [
      "Maximum team size: 4 members (solo play creates a team of 1).",
      "Up to 5 CSV submissions per team per UTC day.",
      "Predictions must contain only class labels present in the hidden solution.",
      "Private leaderboard stays hidden until the host finalizes.",
    ],
  },
  {
    id: "coastal-solar",
    index: "02",
    title: "Coastal Solar Forecast",
    brief: "Predict hourly megawatt output across 14 photovoltaic arrays using weather feeds.",
    metric: "MAE",
    higherIsBetter: false,
    deadline: "Closes in 5 days",
    teams: 129,
    fileName: "solar_hourly_train.csv (112 MB)",
    spark: [18, 28, 44, 52, 68, 76, 86],
    csvFormat: "id,target\nhr_2026_001,14.82\nhr_2026_002,19.10",
    rules: [
      "Lower MAE is better; axis flips rightward on the Score Line.",
      "No future weather leakage permitted beyond forecast issuance time.",
      "Select up to 2 final submissions before deadline.",
    ],
  },
  {
    id: "port-eta",
    index: "03",
    title: "Port Turnaround ETA",
    brief: "Estimate vessel berth turnaround delay (hours) from AIS telemetry snapshots.",
    metric: "RMSE",
    higherIsBetter: false,
    deadline: "Finalizes Friday",
    teams: 96,
    fileName: "port_ais_train.csv (390 MB)",
    spark: [14, 34, 49, 55, 72, 82, 94],
    csvFormat: "id,target\nship_4401,3.25\nship_4402,0.80",
    rules: [
      "All numeric predictions must be finite floating-point numbers.",
      "Missing or duplicate ids fail validation immediately.",
      "Only CSV predictions are accepted — no untrusted code runs.",
    ],
  },
  {
    id: "readmission",
    index: "04",
    title: "Clinical Readmission Risk",
    brief: "Predict 30-day hospital readmission classes from anonymized discharge records.",
    metric: "F1 macro",
    higherIsBetter: true,
    deadline: "Closes in 26 days",
    teams: 214,
    fileName: "clinical_train.csv (64 MB)",
    spark: [25, 31, 41, 61, 69, 74, 88],
    csvFormat: "id,target\npt_1004,1\npt_1005,0",
    rules: [
      "Macro F1 weights minority readmission outcomes equally.",
      "Do not attempt to re-identify anonymized synthetic patient records.",
      "Default final selection picks best 2 public-board entries if none chosen.",
    ],
  },
];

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

const PALETTE_SWATCHES = [
  { role: "Canvas Background", hex: "#FCFBFC", contrast: "Base" },
  { role: "Surface Tint", hex: "#EBDCE9", contrast: "1.28:1" },
  { role: "Brand / Action", hex: "#4D277C", contrast: "10.7:1 AAA" },
  { role: "Body Ink", hex: "#1E132B", contrast: "17.2:1 AAA" },
  { role: "Muted Text", hex: "#6E5B82", contrast: "5.8:1 AA" },
  { role: "Electric Accent (dark bg)", hex: "#7FFFEB", contrast: "9.2:1 on #4D277C" },
  { role: "Teal Raw Fill", hex: "#5CB9AA", contrast: "4.7:1 w/ #4D277C" },
  { role: "Public Score Dot/Text", hex: "#237B6F", contrast: "4.9:1 AA" },
  { role: "Private Score Dot", hex: "#BA5EA0", contrast: "3.9:1 UI" },
  { role: "Private Score Text", hex: "#8E3B78", contrast: "6.7:1 AA" },
  { role: "Error / Failed", hex: "#B4234F", contrast: "6.2:1 AA" },
];

const PIPELINE_STEPS = [
  { key: "upload", label: "Uploading CSV" },
  { key: "pending", label: "Queued · Pending" },
  { key: "scoring", label: "Scoring" },
  { key: "scored", label: "Scored · 0.8664" },
];

const PROMPT_DISMISS_KEY = "arena_auth_prompt_dismissed_v1";

/* Helpers */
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

/* ============================================================================
   Sub-components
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
    if (!enabled) {
      setVisible(false);
      return undefined;
    }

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
   Main Showcase Component
   ============================================================================ */

export default function ArenaShowcase() {
  const [fxEnabled, setFxEnabled] = useState(true);
  const [canHoverPointer, setCanHoverPointer] = useState(true);
  const [isScrolled, setIsScrolled] = useState(false);

  // Score Line state
  const [metricKey, setMetricKey] = useState("f1_macro");
  const [phase, setPhase] = useState("public");
  const [hoveredTeamId, setHoveredTeamId] = useState(null);

  // Hero mini-stage tilt + spotlight
  const heroStageRef = useRef(null);
  const footerRef = useRef(null);

  // Competitions drawer
  const [selectedComp, setSelectedComp] = useState(null);

  // Dataset preview
  const [datasetId, setDatasetId] = useState("clinical");
  const [hoverCell, setHoverCell] = useState({ row: -1, col: -1 });

  // Cosmetic upload-to-score strip
  const [pipelineIdx, setPipelineIdx] = useState(2);
  const [showFailedPreview, setShowFailedPreview] = useState(false);

  // Mock Auth & non-blocking prompt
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

  // Toast
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  }, []);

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

  // IntersectionObserver for section reveals
  useEffect(() => {
    const nodes = document.querySelectorAll(".arena-reveal");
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
      { threshold: 0.12 }
    );
    nodes.forEach((n) => obs.observe(n));
    return () => obs.disconnect();
  }, []);

  // Escape key closes drawer or modal
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setSelectedComp(null);
        setAuthModal((prev) => ({ ...prev, open: false }));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Cycle cosmetic status strip while FX is on
  useEffect(() => {
    if (!fxEnabled || showFailedPreview) return undefined;
    const timer = setInterval(() => {
      setPipelineIdx((prev) => (prev + 1) % PIPELINE_STEPS.length);
    }, 1800);
    return () => clearInterval(timer);
  }, [fxEnabled, showFailedPreview]);

  const activeBoard = METRIC_BOARDS[metricKey];
  const activeDataset = DATASETS.find((d) => d.id === datasetId) || DATASETS[0];
  const isPrivate = phase === "private";

  const metricKeys = Object.keys(METRIC_BOARDS);
  const activeTabIndex = metricKeys.indexOf(metricKey);

  const publicRanks = useMemo(
    () => rankEntries(activeBoard.entries, activeBoard.higherIsBetter, "publicScore"),
    [activeBoard]
  );

  const privateRanks = useMemo(
    () => rankEntries(activeBoard.entries, activeBoard.higherIsBetter, "privateScore"),
    [activeBoard]
  );

  const orderedRows = useMemo(() => {
    const field = isPrivate ? "privateScore" : "publicScore";
    return [...activeBoard.entries].sort((a, b) =>
      activeBoard.higherIsBetter ? b[field] - a[field] : a[field] - b[field]
    );
  }, [activeBoard, isPrivate]);

  const hoveredEntry = useMemo(
    () => activeBoard.entries.find((item) => item.id === hoveredTeamId) || null,
    [activeBoard, hoveredTeamId]
  );

  const youEntry = useMemo(
    () => activeBoard.entries.find((item) => item.isYou) || activeBoard.entries[0],
    [activeBoard]
  );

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

  const requireAuth = (reason, pendingAction) => {
    if (mockUser) {
      pendingAction?.();
      return;
    }
    setAuthModal({ open: true, mode: "login", reason, pendingAction });
  };

  const handleAuthSubmit = (e) => {
    e.preventDefault();
    const displayName =
      authForm.username.trim() ||
      (authForm.email ? authForm.email.split("@")[0] : "solstice_lab");
    setMockUser({ name: displayName });
    const action = authModal.pendingAction;
    setAuthModal({ open: false, mode: "login", reason: "", pendingAction: null });
    handleDismissPrompt();
    showToast(`Signed in (demo) as ${displayName}`);
    if (action) action();
  };

  const handleCopyHex = async (hex) => {
    try {
      await navigator.clipboard.writeText(hex);
      showToast(`Copied ${hex} to clipboard`);
    } catch {
      showToast(`Hex token: ${hex}`);
    }
  };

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

  const handleFooterMove = (e) => {
    if (!fxEnabled || !footerRef.current) return;
    const rect = footerRef.current.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * 100;
    const py = ((e.clientY - rect.top) / rect.height) * 100;
    footerRef.current.style.setProperty("--spot-x", `${px.toFixed(1)}%`);
    footerRef.current.style.setProperty("--spot-y", `${py.toFixed(1)}%`);
  };

  const customCursorActive = fxEnabled && canHoverPointer;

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
          <a href="#top" className="nav-brand" data-cursor="Top">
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
            ARENA
          </a>

          <nav className="nav-links" aria-label="Primary sections">
            <a href="#score-line" className="nav-link" data-cursor="Jump">
              Score Line
            </a>
            <a href="#competitions" className="nav-link" data-cursor="Jump">
              Competitions
            </a>
            <a href="#datasets" className="nav-link" data-cursor="Jump">
              Datasets
            </a>
            <a href="#specimen" className="nav-link" data-cursor="Jump">
              Specimen
            </a>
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
                  showToast("Signed out (mock session cleared)");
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
                      reason: "Sign in to join competitions, form teams, or download datasets.",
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
                      reason: "Create a free demo account to test the gated join flow.",
                      pendingAction: null,
                    })
                  }
                >
                  <span className="btn-dot" aria-hidden="true" />
                  Join Arena
                </MagneticButton>
              </>
            )}
          </div>
        </header>
      </div>

      {/* 2. Hero Stage */}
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
              Frontend visual sandbox · mock data only
            </span>
            <h1 className="hero-title">
              <span className="hero-title-line">Predict sharp.</span>
              <span className="hero-title-line">Watch the</span>
              <span className="hero-title-line">
                <span className="hero-title-accent">shake-up.</span>
              </span>
            </h1>
            <p className="hero-lead">
              A live showcase of the AINS Edition V palette, Clash Display and Archivo
              typography, custom spring-cursor physics, and the Score Line leaderboard —
              every team plotted at its real metric position.
            </p>

            <div className="hero-cta-row">
              <MagneticButton
                className="btn btn-primary"
                magnetic={fxEnabled}
                cursorLabel="Explore"
                onClick={() => {
                  document.getElementById("score-line")?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                <span className="btn-dot" aria-hidden="true" />
                Try the Score Line
              </MagneticButton>
              <MagneticButton
                className="btn btn-secondary"
                magnetic={fxEnabled}
                cursorLabel="Preview"
                onClick={() => setSelectedComp(COMPETITIONS[0])}
              >
                Open Sample Drawer
              </MagneticButton>
            </div>

            <div className="hero-metrics tabular">
              <div>
                <div className="hero-stat-value">03</div>
                <div className="hero-stat-label">Core metrics</div>
              </div>
              <div>
                <div className="hero-stat-value">11</div>
                <div className="hero-stat-label">Verified tokens</div>
              </div>
              <div>
                <div className="hero-stat-value">04</div>
                <div className="hero-stat-label">Max team size</div>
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
                  {isPrivate ? "Private · Finalized" : "Public · Live"}
                </span>
                <span className="hero-stage-meta">{activeBoard.label}</span>
              </div>
              <h2 className="hero-stage-title">{activeBoard.competition}</h2>
              <p className="hero-stage-sub">Click card to preview the public-to-private glide.</p>

              <div className="mini-axis-wrap">
                <div className="mini-axis-line" />
                {activeBoard.entries.map((item) => {
                  const score = isPrivate ? item.privateScore : item.publicScore;
                  const pct = scoreToPercent(score, activeBoard);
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
                  <span>{activeBoard.ticks[0].toFixed(2)}</span>
                  <span>Better →</span>
                  <span>{activeBoard.ticks[activeBoard.ticks.length - 1].toFixed(2)}</span>
                </div>
              </div>

              <div className="hero-stage-footer">
                <div>
                  <div className="hero-stage-score tabular">
                    {(isPrivate ? youEntry.privateScore : youEntry.publicScore).toFixed(
                      activeBoard.precision
                    )}
                  </div>
                  <div className="hero-stage-score-note">
                    {youEntry.team} · Rank #{isPrivate ? privateRanks[youEntry.id] : publicRanks[youEntry.id]}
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

      {/* 3. Centerpiece: The Score Line Showcase */}
      <section id="score-line" className="arena-section arena-section--surface">
        <div className="arena-container arena-reveal">
          <div className="section-header">
            <div>
              <span className="section-kicker">Centerpiece component</span>
              <h2 className="section-title">The Score Line</h2>
              <p className="section-sub">
                A standard table hides how tight teams cluster. Plotting every team at its actual
                score keeps better always to the right — even when flipping MAE or RMSE — and
                animates the ranking shake-up when finalized.
              </p>
            </div>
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

          <div className="scoreline-card">
            <div className="scoreline-card-head">
              <h3 className="scoreline-comp-title">{activeBoard.competition}</h3>
              <span className="scoreline-meta-note">
                {activeBoard.note} · <strong>{isPrivate ? "Private split revealed" : "Public 30% split"}</strong>
              </span>
            </div>

            <div className="scoreline-stage" onMouseLeave={() => setHoveredTeamId(null)}>
              <span className="scoreline-direction-hint">Better →</span>

              <div className="scoreline-gridlines" aria-hidden="true">
                {activeBoard.ticks.map((tick) => (
                  <div key={tick} className="scoreline-tick">
                    <span className="scoreline-tick-label tabular">
                      {tick.toFixed(activeBoard.id === "f1_macro" ? 3 : 1)}
                    </span>
                  </div>
                ))}
              </div>

              <div className={`scoreline-rail ${isPrivate ? "is-private" : ""}`} />

              {/* Ghost trails connecting public position -> private position */}
              {activeBoard.entries.map((entry) => {
                const pubPct = scoreToPercent(entry.publicScore, activeBoard);
                const privPct = scoreToPercent(entry.privateScore, activeBoard);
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
              })}

              {/* Team markers */}
              {activeBoard.entries.map((entry) => {
                const displayScore = isPrivate ? entry.privateScore : entry.publicScore;
                const xPct = scoreToPercent(displayScore, activeBoard);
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
                    aria-label={`${entry.team}: ${displayScore.toFixed(activeBoard.precision)}`}
                    onMouseEnter={() => setHoveredTeamId(entry.id)}
                    onFocus={() => setHoveredTeamId(entry.id)}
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
                      activeBoard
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
                        ).toFixed(activeBoard.precision)}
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
              <span className="legend-item">
                <span className="legend-swatch legend-swatch--private" /> Private score (with ghost trail)
              </span>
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
                    <th className="is-num">Shake-up</th>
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
                        onMouseEnter={() => setHoveredTeamId(entry.id)}
                        onMouseLeave={() => setHoveredTeamId(null)}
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
                          {displayScore.toFixed(activeBoard.precision)}
                        </td>
                        <td className="is-num tabular">{entry.submissions}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Wide Competition Rows */}
      <section id="competitions" className="arena-section">
        <div className="arena-container arena-reveal">
          <div className="section-header">
            <div>
              <span className="section-kicker">Editorial list layout</span>
              <h2 className="section-title">Active Competitions</h2>
              <p className="section-sub">
                Full-width rows replace boxy card grids — pairing metric pills, countdowns, and a
                miniature Score Line spark that wakes up on hover. Click any row to open the drawer.
              </p>
            </div>
          </div>

          <div className="comp-list">
            {COMPETITIONS.map((comp) => (
              <button
                key={comp.id}
                type="button"
                className="comp-row"
                onClick={() => setSelectedComp(comp)}
                data-cursor="View"
              >
                <span className="comp-index tabular">{comp.index}</span>
                <div className="comp-title-group">
                  <h3 className="comp-name">{comp.title}</h3>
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
                  <span className="comp-spark-caption tabular">{comp.teams} teams</span>
                </div>
                <span className="comp-arrow" aria-hidden="true">
                  →
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Dataset Preview Slab */}
      <section id="datasets" className="arena-section arena-section--surface">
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

      {/* 6. Cosmetic Status Strip (UI badge & pulse preview) */}
      <section className="arena-section">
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

      {/* 7. Live Palette & Typography Specimen */}
      <section id="specimen" className="arena-section arena-section--surface">
        <div className="arena-container arena-reveal">
          <div className="section-header">
            <div>
              <span className="section-kicker">AINS Edition V tokens</span>
              <h2 className="section-title">Palette &amp; Type Specimen</h2>
              <p className="section-sub">
                Click any color role swatch to copy its exact hex value. Raw swatches are paired
                with WCAG AA companions where needed for body copy and chart text.
              </p>
            </div>
          </div>

          <div className="specimen-grid">
            <div className="swatch-grid">
              {PALETTE_SWATCHES.map((swatch) => (
                <button
                  key={swatch.hex}
                  type="button"
                  className="swatch-card"
                  onClick={() => handleCopyHex(swatch.hex)}
                  data-cursor="Copy"
                >
                  <div
                    className="swatch-color"
                    style={{ "--swatch-hex": swatch.hex }}
                  >
                    <span className="swatch-contrast">{swatch.contrast}</span>
                  </div>
                  <div className="swatch-info">
                    <div className="swatch-role">{swatch.role}</div>
                    <div className="swatch-hex">{swatch.hex}</div>
                  </div>
                </button>
              ))}
            </div>

            <div className="type-specimen-card">
              <div>
                <div className="type-label">Display · Clash Display 700</div>
                <p className="type-display-sample">Rank #01<br />0.8781</p>
              </div>
              <div>
                <div className="type-label">Body · Archivo 400 / 600</div>
                <p className="type-body-sample">
                  Designed for dense competition tables, rules markdown, and crisp metadata without
                  sacrificing personality.
                </p>
              </div>
              <div>
                <div className="type-label">Tabular numerals check</div>
                <div className="type-tabular-demo tabular">
                  <span>1111.0114</span>
                  <span>8888.9886</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 8. Dark Violet Spotlight Footer */}
      <footer
        ref={footerRef}
        className="arena-footer arena-dark-focus"
        data-dark-surface="true"
        onMouseMove={handleFooterMove}
      >
        <div className="arena-container footer-inner">
          <div className="footer-top">
            <div>
              <h2 className="footer-wordmark">ARENA</h2>
              <p className="footer-tagline">
                Placeholder brand for the competition showcase. Built with React JSX, separated CSS
                tokens, and zero backend dependencies.
              </p>
              <span className="footer-electric-pill">
                <span className="fx-indicator" aria-hidden="true" />
                #7FFFEB on #4D277C · 9.2:1 AAA
              </span>
            </div>

            <div>
              <h3 className="footer-col-title">Surfaces</h3>
              <ul className="footer-link-list">
                <li>
                  <a href="#score-line" className="footer-link">Score Line</a>
                </li>
                <li>
                  <a href="#competitions" className="footer-link">Competitions</a>
                </li>
                <li>
                  <a href="#datasets" className="footer-link">Datasets</a>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="footer-col-title">Design</h3>
              <ul className="footer-link-list">
                <li>
                  <a href="#specimen" className="footer-link">Color roles</a>
                </li>
                <li>
                  <a href="#specimen" className="footer-link">Type specimen</a>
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
              <h3 className="footer-col-title">Demo controls</h3>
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
                    onClick={() => setSelectedComp(COMPETITIONS[0])}
                  >
                    Open drawer preview
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="footer-bottom">
            <span>AINS Edition V palette showcase · Mock data only</span>
            <span>Clash Display + Archivo · Reduced-motion safe</span>
          </div>
        </div>
      </footer>

      {/* 9. Slide-Over Competition Detail Drawer */}
      {selectedComp ? (
        <div
          className="drawer-backdrop"
          onClick={() => setSelectedComp(null)}
          role="dialog"
          aria-modal="true"
          aria-label={selectedComp.title}
        >
          <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-head">
              <div>
                <span
                  className={`metric-pill ${
                    selectedComp.higherIsBetter ? "" : "metric-pill--orchid"
                  }`}
                >
                  {selectedComp.metric} · {selectedComp.deadline}
                </span>
                <h2 className="drawer-title">{selectedComp.title}</h2>
              </div>
              <button
                type="button"
                className="icon-close-btn"
                onClick={() => setSelectedComp(null)}
                aria-label="Close details drawer"
              >
                ×
              </button>
            </div>

            <p className="dataset-desc">{selectedComp.brief}</p>

            <div className="drawer-info-block">
              <h3 className="drawer-block-title">Expected submission format</h3>
              <pre className="drawer-code">{selectedComp.csvFormat}</pre>
            </div>

            <div className="drawer-info-block">
              <h3 className="drawer-block-title">Competition rules (preview)</h3>
              <ul className="drawer-rules-list">
                {selectedComp.rules.map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
            </div>

            <div className="drawer-actions">
              <MagneticButton
                className="btn btn-primary"
                magnetic={fxEnabled}
                cursorLabel="Join"
                onClick={() =>
                  requireAuth(
                    `Sign in to join ${selectedComp.title}.`,
                    () => showToast(`Joined ${selectedComp.title} (mock)`)
                  )
                }
              >
                Join competition
              </MagneticButton>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() =>
                  requireAuth(
                    `Sign in to download ${selectedComp.fileName}.`,
                    () => showToast(`Mock download started: ${selectedComp.fileName}`)
                  )
                }
              >
                Download data
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 10. Non-Blocking Corner Sign-In Prompt */}
      {!mockUser && !promptDismissed ? (
        <aside className="corner-prompt" aria-label="Sign in suggestion">
          <h3 className="corner-prompt-title">Sign in now, or browse later.</h3>
          <p className="corner-prompt-copy">
            Preview every competition, Score Line, and dataset sample freely. Sign in only when you
            join or download.
          </p>
          <div className="corner-prompt-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                setAuthModal({
                  open: true,
                  mode: "login",
                  reason: "Welcome back — test the mock login flow here.",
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
                  reason: "Create a mock player account to unlock gated buttons.",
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

      {/* 11. Contextual Auth Modal */}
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
                onClick={() => setAuthModal((prev) => ({ ...prev, mode: "login" }))}
              >
                Sign in
              </button>
              <button
                type="button"
                className={`modal-tab ${authModal.mode === "register" ? "is-active" : ""}`}
                onClick={() => setAuthModal((prev) => ({ ...prev, mode: "register" }))}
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

              <button type="submit" className="btn btn-primary modal-submit">
                {authModal.mode === "login" ? "Continue (mock)" : "Create demo account"}
              </button>
            </form>

            <p className="modal-note">
              Demo UI only — no credentials are sent anywhere.
            </p>
          </div>
        </div>
      ) : null}

      {/* 12. Toast */}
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