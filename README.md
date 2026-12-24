# Arena

Competition platform for data science: hosts publish a problem with data files, players team up, upload prediction CSVs and climb public and private leaderboards.

> Working name: Arena. Full specification: [docs/requirements.md](docs/requirements.md).

## Stack

- **Backend:** ASP.NET Core on .NET 10, EF Core 10 + Npgsql (PostgreSQL)
- **Scoring worker:** `Arena.Worker` (separate process) + `Arena.Scoring` library (F1 macro, MAE, CSV validation)
- **Storage:** SeaweedFS (S3 API) with signed URLs
- **Auth:** ASP.NET Core Identity, HttpOnly cookie + CSRF header
- **Frontend:** React, Vite, React Router (`web/`)

## Repository layout

```
src/        .NET solution (Arena.Api, Arena.Core, Arena.Infrastructure, Arena.Scoring, Arena.Worker)
tests/      xUnit test projects
web/        React + Vite single-page app
docs/       requirements and notes
seaweedfs/  local S3 configuration
```

## Status

Phase 0 — repository layout and scaffolding in progress. Run instructions will be added as the services come online.
