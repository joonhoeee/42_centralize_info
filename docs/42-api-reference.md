# 42 Intra API v2: what data it gives for 42 Kuala Lumpur

Mapped on 2026-12-06 by calling the live API with an app token (scope: `public`, app type: Community development). Counts are `x-total` at the time of probing.

## Basics

| Thing | Value |
|---|---|
| Base URL | `https://api.intra.42.fr/v2/` |
| Auth (server-side) | `POST /oauth/token` with `grant_type=client_credentials`, `client_id`, `client_secret` → Bearer token, valid 2 h |
| Auth (per student) | OAuth "web application flow" via the app's redirect URI; needed for anything about "me" |
| Rate limit | **2 req/s, 1200 req/h** per app (headers `x-secondly-ratelimit-*`, `x-hourly-ratelimit-*`) |
| Paging | `page[size]` (max 100), `page[number]`; total in `x-total` header |
| Filtering / sorting | `filter[field]=v`, `range[field]=min,max`, `sort=field` / `-field` |
| Gotcha | Requests with Python's default `User-Agent` get **403**. Send your own (`User-Agent: my-app/1.0`). |
| KL campus | **id 34**, "Kuala Lumpur", Sunway FutureX, TZ Asia/Kuala_Lumpur, 2979 users_count |
| KL cursus ids | **21** = 42cursus (core), **9** = C Piscine |

## Endpoints that work with the public scope

### People
| Endpoint | Data | KL count |
|---|---|---|
| `/campus/34/users` | login, names, display name, image, kind (student/admin), staff?, **correction_point**, **wallet**, pool_month/year, current **location** (host or null), alumni?, active? | 2144 |
| `/users/:id` | everything above **plus** embedded cursus_users, projects_users, groups, titles, roles, languages | — |
| `/campus_users?filter[campus_id]=34` | user ↔ campus link, is_primary | 2144 |
| Email / phone | email shows `login@student.42kl.edu.my`; phone is `"hidden"` | — |

### Progress
| Endpoint | Data | KL count |
|---|---|---|
| `/cursus/21/cursus_users?filter[campus_id]=34` | **level**, grade (Cadet…), skills with levels, begin/end, **blackholed_at**, has_coalition | 586 (281 active) |
| `/cursus/9/cursus_users?filter[campus_id]=34` | same, for the Piscine | 1506 |
| `/projects_users?filter[campus]=34` | per student per project: status, **final_mark**, validated?, occurrence (retry #), marked_at, retriable_at, team | 34558 |
| `/projects/:id/projects_users?filter[campus]=34` | same, for one project (who did it, who's on it) | e.g. 706 |
| `/cursus/21/projects` | project catalogue: name, slug, difficulty (XP), parent/children, exam? | 508 |
| `/project_sessions`, `/project_sessions_skills`, `/project_data` | per-campus project settings: solo/team size, estimated time, objectives, skills given, holy-graph coordinates | global |
| `/teams` (+ `/users/:id/teams`) | team members, final mark, status, repo URL, linked evaluations | global (6.4 M) |
| `/quests_users`, `/campus/34/quests` | milestone quest progress (% / validated_at) | 2 KL quests |
| `/accreditations` | named accreditations per user/cursus | global |

### Evaluations
| Endpoint | Data | KL count |
|---|---|---|
| `/scale_teams?filter[campus_id]=34` | every peer evaluation: corrector, corrected, team, begin_at, final_mark, flag (OK/Outstanding/Cheat…), filled_at, comment & feedback | 60506 |
| `/users/:id/scale_teams/as_corrector` / `as_corrected` | one student's evaluations given / received | — |
| `/users/:id/correction_point_historics` | each change to correction points: reason, +/−, running total | — |
| `/feedbacks` | ratings left on evaluations/events | global |

### Campus life
| Endpoint | Data | KL count |
|---|---|---|
| `/campus/34/locations` | log-in sessions on cluster machines: host (e.g. seat name), begin/end, user. `filter[active]=true` = **who's in the cluster right now** | 196904 sessions (9 live at probe) |
| `/campus/34/events` | events: name, description, kind, location, max/registered people, times. `filter[future]=true` | 193 |
| `/events_users` | who signed up for which event | global |
| `/campus/34/exams` | exam sessions: time, room, seats, registered, projects | 650 |
| `/blocs?filter[campus_id]=34` | coalition groups. 42cursus: Unix Unicorns (181), Bug Busters (180), Kernel Kamikazes (183), Segmentation Slayers (182). Piscine: Red Team (147), Blue Team (148) | 2 blocs |
| `/coalitions`, `/coalitions_users?filter[coalition_id]=` | coalition scores; each member's score and rank | — |
| `/campus/34/achievements`, `/achievements_users` | badges and who has them | 158 KL achievements |
| `/titles`, `/titles_users` | titles a student can display | — |
| `/campus/34/products` | intra shop items, price in wallet ₳ | 25 |
| `/announcements` | intra announcements | global |
| `/expertises`, `/expertises_users` | self-declared skills ("contact me") | — |
| `/patronages` | godfather (mentor) ↔ student pairs | — |
| `/groups`, `/groups_users` | user groups (e.g. tutors) | — |
| `/offers` | internship / job offers | 163 |
| `/notions`, `/subnotions`, `/tags` | e-learning content index | — |
| `/apps` | registered API apps (incl. yours, `42 KL Data Explorer`, id 80812) | — |

## Blocked (403) or missing (404) with the public scope

- **403 (needs more scope or staff role):** `slots` (eval slots), `closes` (blackhole/closures), `transactions` & `experiences` (wallet / XP history), `companies`, `internships`, `evaluations`, `flags`, `pools`, `notes`, `user_candidatures`, `certificates`, `bloc_deadlines`, `campus/34/journals`, `levels`, `scales`, `waitlists`, `mailings`, `dashes`, `balances`, `endpoints`, `rules`.
- **404 (no such route):** `exams_users`, `communities`, `topics`, `messages` (forum), `squads`, `campus/34/cursus`, `campus/34/slots`, `users/:id/achievements_users`, `users/:id/feedbacks`, `users/:id/journals`.
- A student's own eval slots require their own login (per-student token).

## Practical notes

- "Global" endpoints (teams, feedbacks, events_users, achievements_users…) ignore campus and are huge; reach them through a user or project (`/users/:id/...`, `/projects/:id/...`) instead.
- 1200 req/h × 100 rows = 120 k rows/h. All KL `projects_users` (~35 k) ≈ 350 requests; all KL `scale_teams` (~60 k) ≈ 600; full `locations` history (~197 k) ≈ 2000 (≈ 1.7 h). Incremental syncs with `range[updated_at]=` are far cheaper.
