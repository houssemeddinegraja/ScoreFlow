<div align="center">

# ScoreFlow

### A prediction competition platform: host a challenge, submit predictions, get scored in the background, climb the leaderboard.

![.NET](https://img.shields.io/badge/.NET-512BD4?style=for-the-badge&logo=dotnet&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)

[Features](#features) · [Architecture](#architecture) · [Quick start](#quick-start) · [Demo](#try-the-demo) · [API](#api-at-a-glance) · [Design decisions](#design-decisions) · [Roadmap](#roadmap)

</div>

![ScoreFlow](docs/Screenshot_20261227_220450.png)
![ScoreFlow](docs/Screenshot_20261227_220517.png)
![ScoreFlow](docs/Screenshot_20261227_220535.png)

---

## Features

| | |
|---|---|
| **Accounts & roles** | Register / login with ASP.NET Core Identity. Roles: **Player**, **Host**, **Admin**. HttpOnly cookie sessions, account lockout after repeated failures. |
| **Competitions** | Hosts create a competition, upload four CSVs (train, test, sample submission, **hidden solution**), then publish it. |
| **Submissions** | Players download the data, upload a prediction CSV, and get a result without the request ever blocking on scoring. |
| **Background scoring** | A worker claims jobs from a **PostgreSQL-backed queue**, validates the file, scores it (MAE) and stores the result. |
| **Live leaderboard** | Best score per player, ties broken by earliest submission, refreshed live in an animated "score line" chart. |
| **Built to be safe** | The solution file is never served, uploads are validated, the daily limit is race-condition-proof, and secrets never live in the repo. |

---

## Architecture

```mermaid
flowchart LR
    UI["React + Vite UI"] -- "/api · cookie auth" --> API

    subgraph P["ASP.NET Core process"]
        API["REST API<br/>(controllers)"]
        W["Scoring worker<br/>(BackgroundService)"]
        S["Scoring library<br/>IMetric · MAE · CSV validator"]
        API ~~~ W
        W --> S
    end

    API --> DB[("PostgreSQL<br/>users · competitions · submissions")]
    W -- "claims jobs with<br/>FOR UPDATE SKIP LOCKED" --> DB
    API --> FS[("File storage<br/>IFileStorage → local disk")]
    W --> FS
```

### Life of a submission

```mermaid
stateDiagram-v2
    [*] --> Pending: player uploads a CSV
    Pending --> Scoring: worker claims the job (5-min lease)
    Scoring --> Scored: file is valid
    Scoring --> Failed: invalid file (player's fault, no retry)
    Scoring --> Pending: platform error, retry (max 3)
    Scoring --> Failed: platform error after 3 attempts
    Scoring --> Scoring: lease expired (worker died), job re-claimed
    Scored --> [*]
    Failed --> [*]
```

---

## Quick start

### Prerequisites

- [.NET SDK](https://dotnet.microsoft.com/download) (the version this repo targets, 10.x)
- [Node.js](https://nodejs.org) 20.19+ (or 22.12+)
- [Docker](https://www.docker.com/products/docker-desktop)
- The EF Core CLI: `dotnet tool install --global dotnet-ef`

### 1. Database

```bash
cp .env.example .env          # then set POSTGRES_PASSWORD in .env
docker compose up -d          # PostgreSQL 17, bound to localhost only
```

### 2. Secrets (kept outside the repo with *user-secrets*)

```bash
cd src/Arena.Api
dotnet user-secrets set "ConnectionStrings:Default" "Host=localhost;Port=5432;Database=arena;Username=arena;Password=<same as POSTGRES_PASSWORD>"
dotnet user-secrets set "Seed:AdminPassword"  "Change-Me-123"
dotnet user-secrets set "Seed:HostPassword"   "Change-Me-123"
dotnet user-secrets set "Seed:PlayerPassword" "Change-Me-123"
```

> Passwords must be 8+ characters with an uppercase letter, a lowercase letter, a digit and a symbol.

### 3. Create the schema and run the API

```bash
dotnet ef database update
dotnet run --launch-profile http      # http://localhost:5114
```

On first start in Development, the app seeds roles, demo accounts and a ready-to-use **demo competition**, then the worker scores the seeded submissions.

### 4. Run the front end

```bash
cd web
npm install
npm run dev                           # http://localhost:5173
```

Vite proxies `/api` to the API, so the browser sees a single origin: the session cookie just works, **no CORS setup needed**.

### 5. Run the tests

```bash
dotnet test
```

---

## Try the demo

### Seeded accounts

Log in with the **email** (passwords are the ones you set in step 2).

| Account | Email | Role |
|---|---|---|
| `admin` | `admin@arena.local` | Admin |
| `host` | `host@arena.local` | Host |
| `player` | `player@arena.local` | Player |
| `alice`, `bob` | `alice@arena.local`, `bob@arena.local` | Player |

### The seeded competition: `demo`

Every row has one `feature`; the hidden rule is `target = 3 × feature + 5` for ids 1 to 20. Scores are **MAE** (lower is better).

| Player | Prediction error | MAE |
|---|---|---|
| alice | always off by 1 | **1.0** |
| bob | always off by 3 | **3.0** |
| player | always off by 6 | **6.0** |

### Walkthrough

1. Register a new account, or sign in as `player`.
2. Open **demo**, read the rules and download the **train**, **test** and **sample submission** files.
3. Upload a prediction CSV with columns `id,target`.
4. Watch it go **Pending → Scored** under *My submissions*.
5. Find yourself on the leaderboard.

<details>
<summary>Need a quick prediction file? (it scores MAE 0.5, first place)</summary>

```bash
awk 'BEGIN{print "id,target"; for(i=1;i<=20;i++) printf "%d,%.1f\n", i, 3*i+5.5}' > my_prediction.csv
```

Any CSV with columns `id,target` and ids 1 to 20 works.

</details>

---

## API at a glance

Interactive docs are served in Development at `/scalar/v1`.

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | Create an account (role: Player) and sign in |
| `POST` | `/api/auth/login` | Public | Sign in with email or username |
| `POST` | `/api/auth/logout` | Signed in | Sign out |
| `GET` | `/api/auth/me` | Signed in | Current user and roles |
| `GET` | `/api/competitions` | Public | List published competitions (paged) |
| `GET` | `/api/competitions/{slug}` | Public* | Details and files (*drafts: owner or admin only) |
| `POST` | `/api/competitions` | Host / Admin | Create a draft competition |
| `POST` | `/api/competitions/{slug}/files?kind=` | Owner | Upload `Train`, `Test`, `SampleSubmission` or `Solution` |
| `GET` | `/api/competitions/{slug}/files/{fileId}` | Signed in | Download a data file (**never the solution**) |
| `POST` | `/api/competitions/{slug}/publish` | Owner | Validate and activate |
| `POST` | `/api/competitions/{slug}/close` | Owner | Close the competition |
| `POST` | `/api/competitions/{slug}/submissions` | Signed in | Upload predictions (returns `Pending`) |
| `GET` | `/api/competitions/{slug}/submissions/mine` | Signed in | Your submissions and their status |
| `GET` | `/api/submissions/{id}` | Owner | One submission |
| `GET` | `/api/competitions/{slug}/leaderboard` | Public | Best score per player |

---

## Design decisions

| Topic | Decision | Why |
|---|---|---|
| **Job queue** | A `Pending` row in PostgreSQL *is* the job | No extra infrastructure; the job is created in the same database as everything else. Fine at this volume (a broker would be the next step). |
| **Safe concurrency** | `FOR UPDATE SKIP LOCKED` when claiming | Several workers can run without ever taking the same job. |
| **Crash recovery** | 5-minute **lease** (`LockedUntil`) plus an attempt counter | A dead worker's job is picked up again, and a slow worker can't overwrite a newer result. |
| **Failure handling** | Bad file → fail immediately. Platform error → retry up to 3 times | The player's mistakes aren't retried; ours are. Details stay in logs, players see a generic message. |
| **Scoring library** | Separate project with no web or database dependency | Pure logic, so tests run in milliseconds. `IMetric` is a Strategy: adding RMSE means one new class. |
| **File storage** | Behind an `IFileStorage` interface, server-generated keys | Swapping local disk for S3 or SeaweedFS is one class and one line in `Program.cs`. User file names never touch the disk. |
| **Auth** | Identity + HttpOnly, SameSite cookie, 401/403 (no redirects) | It's a browser app, and the API must answer like an API. |
| **Daily limit** | Count + insert in one transaction under a per-user advisory lock | Parallel uploads can't sneak past the limit. |
| **DTOs** | Controllers never return entities | No leaked hashes, no accidental over-posting. |
| **Secrets** | `.env` and *user-secrets*, both outside git | Only `.env.example` with fake values is committed. |

### Scoring

**MAE** = mean of `|truth − prediction|`, **lower is better**. Predictions are matched to the solution **by id** (row order doesn't matter), and the file must have the same header and exactly the same ids as the solution. Error messages never reveal solution values.

---

## Project structure

```text
.
├── Arena.slnx
├── docker-compose.yml          # PostgreSQL 17
├── .env.example                # template for local settings
├── src/
│   ├── Arena.Api/              # ASP.NET Core API + background worker
│   │   ├── Controllers/        # Auth · Competitions · Submissions · Leaderboard
│   │   ├── Data/               # DbContext · Seeder
│   │   ├── Models/ · Dtos/     # Entities · request/response contracts
│   │   ├── Services/           # IFileStorage + local-disk implementation
│   │   ├── Workers/            # ScoringWorker (the queue consumer)
│   │   └── Migrations/
│   └── Arena.Scoring/          # IMetric · MAE · CSV validator · submission scorer
├── tests/
│   └── Arena.Scoring.Tests/    # xUnit tests
├── web/                        # React + Vite front end
├── docs/                       # requirements and architecture notes
└── seaweedfs/                  # reserved for future object storage
```

> The code keeps its original working name, *Arena*, in solution and namespaces. The product is called **ScoreFlow**.

---

## Testing

`dotnet test` runs the scoring library's tests: the MAE metric (including a hand-computed case), the CSV validator (empty file, wrong columns, duplicates, `NaN`, header-only), and the full scorer (shuffled rows, missing or extra ids, wrong header, and a test that **error messages never leak solution values**).

---

## Roadmap

Deliberately left out to keep the first version small and solid:

- **Teams** and invite codes (today each player competes alone)
- **Public / private leaderboard split**, so players can't probe the test set by repeated submissions (today the score on the board is the final score; the daily limit is the mitigation)
- More metrics (RMSE, F1 macro) via `IMetric`
- Antiforgery tokens for state-changing requests, and rate limiting
- Direct-to-storage uploads and an S3-compatible backend
- Integration tests and CI

> The front end also contains a **design showcase** (sample data) alongside the live views. Use the *Showcase / Live data* switch on the leaderboard to toggle between them.

---

<div align="center">

Built with ASP.NET Core, PostgreSQL and React.

</div>