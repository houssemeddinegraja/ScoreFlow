# Arena: final requirements and architecture

Version 1.0, 23 December 2026. "Arena" is a working name.

This document replaces the earlier requirements and architecture draft.

## Contents

1. Overview and scope
2. Users and permissions
3. Functional requirements
4. Non-functional requirements
5. Technology decisions
6. Architecture
7. Project structure
8. Data model
9. Authentication and security
10. API
11. File formats, scoring and the job queue
12. Frontend structure
13. UI and visual design
14. Local setup
15. Testing
16. Build plan
17. Demo script
18. Changes from the draft, assumptions and open items

---

## 1. Overview and scope

A small competition platform for data science. A host publishes a problem with data files. Players download the data, train a model on their own machine and upload predictions as a CSV file. The platform scores the file against a hidden solution and ranks teams on a leaderboard.

It is a demo, run locally, to be shown in an interview.

### In version 1

- Registration, login, logout and roles
- Public browsing for visitors
- Competitions with data files, rules and a hidden solution
- Teams of up to 4, joined with an invite code
- CSV submissions, scored in the background
- Public and private leaderboards
- Metrics: F1 macro and MAE
- Datasets with immutable versions

### Not in version 1

Notebooks, running user code, discussions, public profiles, email verification, password reset by email, cloud deployment, ROC AUC, RMSE, log loss and accuracy.

---

## 2. Users and permissions

| Role | How you get it |
| --- | --- |
| Visitor | Not signed in |
| Player | Every registered account |
| Host | Granted by an admin |
| Admin | Seeded at startup |

| Action | Visitor | Player | Host | Admin |
| --- | --- | --- | --- | --- |
| Browse competitions, datasets, public leaderboards | Yes | Yes | Yes | Yes |
| Preview the first 20 rows of a data file | Yes | Yes | Yes | Yes |
| Download dataset files | No | Yes | Yes | Yes |
| Download competition files | No | After joining | After joining or own | Yes |
| Join, form a team, submit | No | Yes | Not in own competition | Yes |
| Create and publish datasets | No | Yes | Yes | Yes |
| Create, publish, close, finalize competitions | No | No | Own only | Yes |
| Grant roles, suspend accounts | No | No | No | Yes |

A solution file can never be downloaded or previewed through the API.

---

## 3. Functional requirements

### Accounts

- **A1** A visitor registers with a username, email and password. Username and email are unique, ignoring case.
- **A2** Registration signs the person in.
- **A3** A person logs in with email or username, with an optional "remember me".
- **A4** Five failed logins lock the account for 5 minutes.
- **A5** A signed-out visitor who tries a protected action is asked to sign in, then returned to the same page.
- **A6** On a first visit, a small non-blocking card offers: Sign in, Create account, Keep browsing. A dismissal is remembered.
- **A7** An admin grants or removes the Host role and suspends or restores accounts.

### Competitions

- **C1** A host creates a draft with title, slug, description, rules, metric, start and end dates, daily submission limit (default 5), maximum team size (1 to 4) and number of final selections (default 2).
- **C2** The host uploads train, test and sample submission files, then the solution file.
- **C3** The worker validates the solution file. The host sees every error found.
- **C4** Publishing requires all required files and a valid solution. It moves the competition from Draft to Active.
- **C5** After publishing, the metric, files and solution are frozen.
- **C6** Submissions are accepted only while the competition is Active and the current time is between the start and end dates.
- **C7** The host can close early. Passing the end date stops submissions automatically.
- **C8** Finalizing is allowed once the competition is closed or past its end date and no submission is waiting or being scored. It reveals the private leaderboard.

### Teams

- **T1** Joining creates a team of one, or adds the player to a team by invite code.
- **T2** A player belongs to one team per competition.
- **T3** A player can leave or switch only while the current team has no submissions.
- **T4** A team cannot exceed the competition's maximum size.
- **T5** An empty team is deleted. If the leader leaves, the longest-standing member takes over.

### Submissions and leaderboards

- **S1** A team member uploads a CSV file of up to 50 MB.
- **S2** The daily limit is per team and resets at 00:00 UTC.
- **S3** Every accepted submission counts, including invalid files. A submission that failed because of a platform error does not.
- **S4** Each submission shows its status: Pending, Scoring, Scored or Failed, with a readable reason.
- **S5** Players see only public scores until the competition is finalized.
- **S6** A team selects up to the allowed number of scored submissions for final ranking. With no selection, its best ones by public score are used.
- **S7** Public ranking uses each team's best public score. Private ranking uses the best private score among its selected submissions.
- **S8** On a tie, the submission made first ranks higher.

### Datasets

- **D1** A signed-in user creates a dataset with title, slug, description and license.
- **D2** A version starts as a draft, receives files and is then published.
- **D3** A published version never changes. A change means a new version.
- **D4** A dataset appears publicly once it has a published version. Drafts are visible only to the owner.
- **D5** Each file is at most 500 MB. CSV files get a 20-row preview.

---

## 4. Non-functional requirements

| Area | Requirement |
| --- | --- |
| Speed | A 100,000-row submission is scored within 30 seconds |
| API response | Ordinary reads answer in under 300 ms locally |
| Reliability | No accepted submission is lost if the worker or API restarts |
| Correctness | Metrics match scikit-learn within 1e-9 |
| Security | Solution files are unreadable by the API |
| Accessibility | Keyboard usable, visible focus, text contrast of at least 4.5:1 |
| Responsiveness | Usable from 360 px wide |
| Offline demo | Runs with no internet after the first setup, fonts included |

---

## 5. Technology decisions

| Area | Choice | Reason |
| --- | --- | --- |
| API and worker | ASP.NET Core on .NET 10 (LTS) | .NET 8 support ended in November 2026 |
| ORM | EF Core 10 with Npgsql | Migrations and typed queries |
| Database | PostgreSQL | Also serves as the job queue |
| File storage | SeaweedFS, S3 API | Replaces MinIO, whose repository is archived |
| Storage client | AWSSDK.S3 | Keeps other S3 providers possible |
| Accounts | ASP.NET Core Identity | Hashing, roles and lockout included |
| Session | HttpOnly cookie | JavaScript cannot read it |
| Frontend | React, JavaScript, Vite, React Router | Single-page app |
| CSV | CsvHelper | Handles quoting and streaming |
| Tests | xUnit, scikit-learn as reference | |

---

## 6. Architecture

```mermaid
flowchart LR
    B[React app] -->|/api with cookie| A[ASP.NET Core API]
    B -->|signed URLs| S[(SeaweedFS)]
    A --> D[(PostgreSQL)]
    A --> S
    W[Scoring worker] --> D
    W --> S
    W --> L[Arena.Scoring]
```

The API is a modular monolith. The worker is a separate process so that heavy or broken files cannot slow down the API.

File bytes travel directly between the browser and storage through signed URLs. The API checks permissions and issues the URLs.

### Storage buckets

| Bucket | Content | API | Worker |
| --- | --- | --- | --- |
| `arena-files` | Competition and dataset files | Read, write | Read |
| `arena-submissions` | Uploads and accepted submissions | Read, write | Read |
| `arena-solutions` | Solution files | Write only | Read |

No bucket is publicly readable. Signed URLs expire after 10 minutes.

### Object keys

```
arena-files/competitions/{competitionId}/{fileId}/{fileName}
arena-files/datasets/{datasetId}/v{number}/{fileId}/{fileName}
arena-submissions/uploads/{userId}/{uploadId}.csv
arena-submissions/accepted/{submissionId}.csv
arena-solutions/{competitionId}/{version}.csv
```

The server generates every key. A client never chooses a path.

---

## 7. Project structure

```
arena/
  docker-compose.yml
  .env.example
  seaweedfs/s3.json
  README.md
  src/
    Arena.Api/             controllers, auth, request and response types
    Arena.Core/            entities, enums, business rules, interfaces
    Arena.Infrastructure/  DbContext, migrations, storage client
    Arena.Scoring/         metrics and CSV validation, no dependencies on the rest
    Arena.Worker/          job loop for submissions and solution checks
  tests/
    Arena.Scoring.Tests/
    Arena.Core.Tests/
    Arena.Api.Tests/
  web/
    src/
      app/                 router, providers, layout
      features/
        auth/
        competitions/
        teams/
        submissions/
        leaderboard/
        datasets/
        host/
        admin/
      components/          Button, Dialog, Table, FileUpload, ScoreLine
      lib/                 api client, formatting, hooks
      styles/              tokens.css, base.css
      assets/              fonts, logo
```

Dependencies point inward: `Api`, `Worker` and `Infrastructure` depend on `Core`. `Scoring` stands alone.

---

## 8. Data model

All ids are GUIDs. All times are stored in UTC. Enums are stored as text.

### Relationships

```mermaid
erDiagram
    USER ||--o{ COMPETITION : hosts
    COMPETITION ||--o{ COMPETITION_FILE : has
    COMPETITION ||--o{ TEAM : has
    TEAM ||--o{ TEAM_MEMBER : includes
    USER ||--o{ TEAM_MEMBER : is
    TEAM ||--o{ SUBMISSION : makes
    USER ||--o{ DATASET : owns
    DATASET ||--o{ DATASET_VERSION : has
    DATASET_VERSION ||--o{ DATASET_FILE : contains
```

### Users

ASP.NET Core Identity tables. Added field: `CreatedAt`. Suspension uses the lockout end date.

### Competition

| Field | Type | Notes |
| --- | --- | --- |
| Id | uuid | |
| HostId | uuid | |
| Slug | text | Unique |
| Title | text | Up to 120 characters |
| Description, Rules | text | Markdown, raw HTML disabled |
| Metric | enum | `F1Macro`, `Mae` |
| StartsAt, EndsAt | timestamptz | End is after start |
| DailyLimit | int | Default 5 |
| MaxTeamSize | int | 1 to 4 |
| FinalSelectionCount | int | Default 2 |
| Status | enum | `Draft`, `Active`, `Closed`, `Finalized` |

Whether a higher score is better follows from the metric.

```
Draft --publish--> Active --close--> Closed --finalize--> Finalized
                     |                                        ^
                     +------ finalize after EndsAt -----------+
```

### CompetitionFile

| Field | Type | Notes |
| --- | --- | --- |
| Id, CompetitionId | uuid | |
| Kind | enum | `Train`, `Test`, `SampleSubmission`, `Solution`, `Other` |
| FileName, StorageKey | text | |
| SizeBytes | bigint | |
| Sha256 | text | Filled by the worker for the solution |
| Version | int | Increases when a draft's solution is replaced |
| ValidationStatus | enum | `NotNeeded`, `Pending`, `Valid`, `Invalid` |
| ValidationErrors | text | |
| PublicRows, PrivateRows | int | Solution only |

### Team and TeamMember

| Table | Fields | Constraints |
| --- | --- | --- |
| Team | Id, CompetitionId, Name, LeaderId, InviteCode, CreatedAt | Unique (CompetitionId, Name); unique InviteCode |
| TeamMember | TeamId, UserId, CompetitionId, JoinedAt | Unique (CompetitionId, UserId) |

### Submission

| Field | Type | Notes |
| --- | --- | --- |
| Id, TeamId, UserId, CompetitionId | uuid | |
| StorageKey, FileName | text | |
| Note | text | Optional |
| Status | enum | `Pending`, `Scoring`, `Scored`, `Failed` |
| FailureKind | enum | `InvalidFile`, `PlatformError` |
| ErrorMessage | text | |
| PublicScore, PrivateScore | double | |
| IsSelectedFinal | bool | |
| LockedUntil | timestamptz | |
| AttemptCount | int | |
| MetricVersion, SolutionVersion | int | |
| CreatedAt, ScoredAt | timestamptz | |

Indexes: (Status, CreatedAt); (TeamId, CreatedAt); (CompetitionId, TeamId, PublicScore).

### Datasets

| Table | Fields | Constraints |
| --- | --- | --- |
| Dataset | Id, OwnerId, Slug, Title, Description, License, CreatedAt | Unique Slug |
| DatasetVersion | Id, DatasetId, Number, Notes, PublishedAt (null while draft) | Unique (DatasetId, Number) |
| DatasetFile | Id, VersionId, FileName, StorageKey, SizeBytes | Unique (VersionId, FileName) |

---

## 9. Authentication and security

### Flow

1. The app calls `GET /api/auth/me` on load.
2. Before a write, it has a token from `GET /api/auth/csrf`.
3. Login or registration sets the cookie.
4. The app fetches a new token, because the token is tied to the user.

### Settings

| Setting | Value |
| --- | --- |
| Cookie | HttpOnly, SameSite=Lax, Secure when served over HTTPS |
| Lifetime | 8 hours sliding; 14 days with "remember me" |
| Antiforgery header | `X-CSRF-TOKEN` on POST, PUT, PATCH, DELETE |
| Password | At least 8 characters |
| Lockout | 5 failures, 5 minutes |
| Rate limit | 10 login or register calls per minute per address |
| Security stamp check | Every minute, so suspension takes effect quickly |

### Rules

- The API checks every permission. The UI only hides what a person cannot do.
- A return address after login must be a relative path.
- Login errors do not say whether the account exists.
- Upload size is checked after upload, before the file is accepted.
- An accepted upload is copied to a new key, so an old signed URL cannot change it.
- Markdown is rendered with raw HTML disabled.
- Secrets live in `.env`, which is not committed.

---

## 10. API

Base path `/api`. JSON in camelCase. Lists take `page` and `pageSize` (default 20, maximum 100) and return `{ items, page, pageSize, total }`.

### Auth

| Method and path | Access | Body |
| --- | --- | --- |
| GET `/auth/csrf` | All | |
| POST `/auth/register` | Visitor | `userName, email, password` |
| POST `/auth/login` | Visitor | `login, password, rememberMe` |
| POST `/auth/logout` | Signed in | |
| GET `/auth/me` | Signed in | returns `id, userName, email, roles` |

### Competitions

| Method and path | Access |
| --- | --- |
| GET `/competitions` | All |
| GET `/competitions/{slug}` | All (drafts: host and admin) |
| POST `/competitions` | Host |
| PATCH `/competitions/{slug}` | Owner |
| POST `/competitions/{slug}/files/upload-url` | Owner, draft only |
| POST `/competitions/{slug}/files` | Owner, draft only |
| GET `/competitions/{slug}/files/{id}/preview` | All, never the solution |
| GET `/competitions/{slug}/files/{id}/download-url` | Team member or owner |
| POST `/competitions/{slug}/publish` | Owner |
| POST `/competitions/{slug}/close` | Owner |
| POST `/competitions/{slug}/finalize` | Owner |

### Teams

| Method and path | Access |
| --- | --- |
| GET `/competitions/{slug}/team` | Signed in |
| POST `/competitions/{slug}/teams` | Signed in |
| POST `/competitions/{slug}/teams/join` | Signed in, body `inviteCode` |
| POST `/competitions/{slug}/team/leave` | Member |

### Submissions and leaderboard

| Method and path | Access |
| --- | --- |
| POST `/competitions/{slug}/submissions/upload-url` | Member |
| POST `/competitions/{slug}/submissions` | Member, body `uploadId, fileName, note` |
| GET `/competitions/{slug}/submissions/mine` | Member |
| GET `/submissions/{id}` | Member of that team |
| PUT `/submissions/{id}/final` | Member, body `selected` |
| GET `/competitions/{slug}/leaderboard?split=public` | All |
| GET `/competitions/{slug}/leaderboard?split=private` | All, after finalizing |

A leaderboard row holds `rank, teamId, teamName, score, entries, lastSubmittedAt`.

### Datasets

| Method and path | Access |
| --- | --- |
| GET `/datasets` | All |
| GET `/datasets/{slug}` | All |
| POST `/datasets` | Signed in |
| PATCH `/datasets/{slug}` | Owner |
| POST `/datasets/{slug}/versions` | Owner |
| POST `/datasets/{slug}/versions/{n}/files/upload-url` | Owner, draft |
| POST `/datasets/{slug}/versions/{n}/files` | Owner, draft |
| POST `/datasets/{slug}/versions/{n}/publish` | Owner, at least one file |
| GET `/datasets/{slug}/versions/{n}/files/{id}/preview` | All, published |
| GET `/datasets/{slug}/versions/{n}/files/{id}/download-url` | Signed in |

### Admin

| Method and path | Access |
| --- | --- |
| GET `/admin/users` | Admin |
| PUT `/admin/users/{id}/roles` | Admin |
| POST `/admin/users/{id}/suspend` and `/restore` | Admin |

### Errors

Errors use ProblemDetails with an added `code` field.

| Status | Codes |
| --- | --- |
| 400 | `validation_failed`, `upload_missing`, `file_too_large` |
| 401 | `unauthenticated`, `invalid_credentials` |
| 403 | `forbidden`, `not_on_team`, `account_locked` |
| 404 | `not_found`, `invalid_invite_code` |
| 409 | `email_taken`, `username_taken`, `already_on_team`, `team_full`, `team_has_submissions`, `competition_not_active`, `solution_not_valid`, `submissions_still_scoring`, `selection_limit_reached` |
| 429 | `daily_limit_reached`, `rate_limited` |

---

## 11. File formats, scoring and the job queue

### CSV rules

UTF-8, comma separated, one header row. The sample submission's header defines the id column and the target column.

Sample submission and submissions:

```
id,target
1,0
2,1
```

Solution (the same two columns plus `Usage`):

```
id,target,Usage
1,0,Public
2,1,Private
```

The `Usage` column alone decides the public and private split.

### Solution validation

- Columns match the sample submission, plus `Usage`.
- Ids are unique and equal the sample's ids.
- `Usage` is `Public` or `Private`, and both appear.
- No target is empty. For MAE, every target is a finite number.

### Submission validation

- Columns match the sample submission.
- Ids are unique, with none missing and none extra.
- No value is empty.
- For F1 macro, every label exists in the solution.
- For MAE, every value is a finite number.

Error messages name the problem and the first offending row. They never reveal solution values.

### Metrics

| Metric | Definition | Better |
| --- | --- | --- |
| F1 macro | Unweighted mean of per-class F1. Classes are the union of true and predicted labels in the split. An undefined F1 counts as 0 | Higher |
| MAE | Mean of the absolute differences | Lower |

Labels are compared as trimmed text, case sensitive. Public and private scores are computed separately on their own rows. Numbers are parsed with a dot as the decimal separator.

```csharp
public interface IMetric
{
    MetricType Type { get; }
    int Version { get; }
    bool HigherIsBetter { get; }
    double Score(IReadOnlyList<string> truth, IReadOnlyList<string> predicted);
}
```

### Creating a submission

1. The API issues an upload URL.
2. The browser uploads the file.
3. In one transaction, the API locks the team row, checks status, dates, size and daily count, and inserts a `Pending` submission.
4. It copies the file to the accepted key.

The row becomes visible to the worker only after the copy succeeds.

### Claiming a job

```sql
UPDATE "Submissions"
SET "Status" = 'Scoring',
    "LockedUntil" = now() + interval '5 minutes',
    "AttemptCount" = "AttemptCount" + 1
WHERE "Id" = (
    SELECT "Id" FROM "Submissions"
    WHERE "Status" = 'Pending'
       OR ("Status" = 'Scoring' AND "LockedUntil" < now())
    ORDER BY "CreatedAt"
    LIMIT 1
    FOR UPDATE SKIP LOCKED
)
RETURNING *;
```

### Worker rules

- Poll every second when idle. Solution checks use the same pattern.
- An invalid file fails at once with `InvalidFile`.
- A temporary error is retried. After 3 attempts the job fails with `PlatformError`.
- Save a result only if `AttemptCount` still matches the claimed value.
- The browser polls a waiting submission every 2 seconds.

---

## 12. Frontend structure

### Routes

| Path | Page | Access |
| --- | --- | --- |
| `/` | Home: active competitions and new datasets | All |
| `/competitions` | List | All |
| `/competitions/:slug` | Overview | All |
| `/competitions/:slug/data` | Files and previews | All |
| `/competitions/:slug/leaderboard` | Score line and table | All |
| `/competitions/:slug/team` | Team and invite code | Signed in |
| `/competitions/:slug/submit` | Upload and history | Member |
| `/datasets`, `/datasets/:slug` | List and detail | All |
| `/datasets/new` | Create | Signed in |
| `/login`, `/register` | Forms | Visitor |
| `/host`, `/host/competitions/new`, `/host/competitions/:slug` | Management | Host |
| `/admin` | Users | Admin |
| `*` | Not found | All |

### Key pieces

| Piece | Job |
| --- | --- |
| `AuthProvider`, `useAuth` | Current user, login, logout |
| `ProtectedRoute` | Redirects with a return path |
| `requireAuth(reason, action)` | Opens the sign-in dialog, then runs the action |
| `apiClient` | `fetch` wrapper: antiforgery header, error parsing |
| `WelcomeCard` | The first-visit sign-in card |
| `SignInDialog` | Names why signing in is needed |
| `ScoreLine` | The leaderboard drawing, in SVG |
| `FileUpload` | Upload with progress, using `XMLHttpRequest` |
| `usePolling` | Refreshes a waiting submission |

The welcome card stores its dismissal in `localStorage` under `arena.welcomeDismissed`. It never appears for a signed-in user or on the login and register pages.

---

## 13. UI and visual design

The look follows the AINS Edition V palette and type.

### Colors

| Token | Value | Use |
| --- | --- | --- |
| `--paper` | `#FCFBFC` | Page background |
| `--mist` | `#EBDCE9` | Panels, row hover, sidebar areas |
| `--violet` | `#4D277C` | Headings, body text, primary buttons |
| `--orchid` | `#BA5EA0` | Private score marks, large accents |
| `--orchid-ink` | `#8F3D78` | Orchid-colored small text |
| `--teal` | `#5CB9AA` | Decorative threads, fills |
| `--teal-ink` | `#1F6F63` | Public score marks and text |
| `--aqua` | `#7FFFEB` | Highlight of your own team, focus ring on violet |
| `--muted` | `#6B5A7E` | Secondary text |
| `--danger` | `#B42318` | Errors |

`--orchid-ink`, `--teal-ink`, `--muted` and `--danger` are additions for readability.

### Contrast

| Text color | On paper | On mist | Rule |
| --- | --- | --- | --- |
| violet | 10.7 | 8.4 | Any text |
| teal-ink | 5.8 | 4.5 | Any text |
| orchid-ink | 6.5 | 5.1 | Any text |
| muted | 6.0 | 4.7 | Any text |
| danger | 6.4 | 5.0 | Any text |
| orchid | 3.9 | 3.1 | Large text and graphics only |
| teal | 2.3 | 1.8 | Never text or meaningful marks on light |
| aqua | 1.2 | 1.1 | Never on light; 9.2 on violet |

### Type

| Role | Font |
| --- | --- |
| Display and headings | Clash Display, semibold and bold |
| Text, tables, forms | Archivo |

Scale in px: 14, 16, 20, 25, 31, 49. Scores use `font-variant-numeric: tabular-nums`. Self-host both fonts (Clash Display from Fontshare, Archivo from Google Fonts) and check their licenses.

### The thread and the score line

The brand's thin flowing lines become the structure of the leaderboard. A violet thread curves in from the left, runs perfectly straight as the score axis, and finishes in a small loop past the best end. Data sits only on the straight part, so positions stay exact.

```
                                                        _
 ~.      0.70        0.75        0.80        0.85      ( )
   `~.___|___________|___________|___________|_________/  ~
              o   oo  o     oooo     o    (o)
                                          you
```

- Better is always to the right, including for MAE.
- A public score is a teal-ink circle. A private score is an orchid diamond. Shape and color both differ.
- Your team has a violet ring with an aqua center.
- Points that overlap stack vertically.
- Hover or focus shows the team and score.
- On first view after finalizing, points slide from public to private positions. A toggle replays it. With reduced motion, they change without sliding.
- The ranking table always follows, and carries the same information as text.

### Layout

Left aligned, maximum width 1100 px, generous space, thin dividers instead of boxed cards.

```
 [logo] Arena      Competitions   Datasets          Sign in

 Titanic survival                        [ Join competition ]
 F1 macro, closes in 12 days
 Overview   Data   Leaderboard   Submit
 -----------------------------------------------------------
 (score line)
 Rank   Team            Score     Entries   Last
 1      overfitters     0.8421    7         2 hours ago
```

- **Competition list:** wide rows with title, metric, time left, team count and a miniature score line.
- **Dataset page:** the file preview table comes first, the description after it.
- **Submit page:** a large drop area, remaining attempts today, then history.
- **Welcome card:** bottom right on desktop, full width at the bottom on phones.

### Logo

Use the official summit logo file (SVG preferred) in the header and on the sign-in pages. Keep the large head drawing to the sign-in pages, faint, as in the palette sheet.

### Interface text

| Situation | Text |
| --- | --- |
| Welcome card | Sign in now, or browse and sign in later. |
| Join while signed out | Sign in to join this competition. |
| Download while signed out | Sign in to download this file. |
| No submissions | No submissions yet. Upload a CSV to get your first score. |
| Missing ids | 12 ids are missing from your file. The first is 41. |
| Daily limit | You have used today's 5 submissions. The count resets at 00:00 UTC. |

Every page has loading, empty, error and success states.

---

## 14. Local setup

| Service | Port | Notes |
| --- | --- | --- |
| postgres | 5432 | Named volume |
| seaweedfs | 8333 | S3 API, named volume |
| api | 8080 | Serves the React build in the demo |
| worker | | No port |
| web (development) | 5173 | Vite, proxies `/api` to 8080 |

| Variable | Purpose |
| --- | --- |
| `ConnectionStrings__Default` | PostgreSQL |
| `Storage__InternalUrl` | `http://seaweedfs:8333`, for server calls |
| `Storage__PublicUrl` | `http://localhost:8333`, for signed URLs |
| `Storage__AccessKey`, `Storage__SecretKey` | Different for API and worker |
| `Seed__AdminPassword` | Admin account |
| `Seed__Demo` | `true` loads demo data |

Pin image versions in Docker Compose. Configure bucket CORS to allow `http://localhost:5173` and `http://localhost:8080`.

### Seed data

One admin, one host, several players, one active competition and one finalized competition with synthetic data, teams with varied scores, and one dataset with two versions.

---

## 15. Testing

| Level | What |
| --- | --- |
| Unit | Metrics against scikit-learn fixtures, including a class that is never predicted |
| Unit | Every CSV validation rule |
| Unit | Status changes, team rules, ranking and ties |
| Integration | Register, join, submit, score, leaderboard, against real PostgreSQL and SeaweedFS |
| Concurrency | 10 parallel submissions with a limit of 5 accept exactly 5 |
| Recovery | Kill the worker mid-job; the job finishes after restart |
| Security | A visitor gets 401 on protected calls; API storage keys cannot read a solution |
| Manual | Keyboard only, 360 px width, reduced motion |

---

## 16. Build plan

| Step | Build | Done when |
| --- | --- | --- |
| 1 | Solution, Docker Compose, design tokens, fonts | All services start and React reaches the API |
| 2 | Accounts, roles, welcome card, sign-in dialog | A visitor is prompted, registers and returns |
| 3 | Competitions, files, host screens, solution check | A host publishes; the solution stays hidden |
| 4 | `Arena.Scoring` and its tests | Results match scikit-learn |
| 5 | Teams, submissions, worker, leaderboard, score line | An uploaded CSV appears on the board |
| 6 | Close, final selection, finalize, animation | The private ranking is revealed |
| 7 | Datasets and versions | Version 2 leaves version 1 unchanged |
| 8 | Seed data, admin page, README, full tests | The demo script runs on a clean machine |

After step 5 the project can already be demonstrated. If time runs short, seed the private results for step 6 and drop step 7.

---

## 17. Demo script

1. Browse competitions and a dataset as a visitor.
2. Click Join, register, and land back on the competition.
3. Download the data and upload a prepared CSV.
4. Upload a broken CSV and show the error.
5. Stop the worker, submit, show `Pending`, start the worker.
6. Show the score line.
7. As host, finalize and watch the ranking move.
8. Explain one trade-off: PostgreSQL as the queue.

---

## 18. Changes from the draft, assumptions and open items

### Changes

- .NET 8 became .NET 10.
- MinIO became SeaweedFS.
- JWT became cookie authentication.
- Added publish, leave team, invite code and solution validation.
- The public share setting was removed; the `Usage` column decides the split.
- The private leaderboard appears after finalizing, not at closing.
- Version 1 has two metrics.
- Datasets are in version 1.

### Assumptions to confirm

- Dataset downloads need an account; previews do not.
- Any signed-in user can publish a dataset.
- A host cannot compete in their own competition.
- Invalid files count toward the daily limit.

### Open items

- Interview date, which decides how far down the build plan to go.
- Final product name.
- Official logo file.

### Later

More metrics, email verification and password reset, live updates with SignalR, cached leaderboards, a message broker, discussions, profiles, cloud deployment.
