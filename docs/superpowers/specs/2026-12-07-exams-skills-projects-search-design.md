# Exam registration, full radar, projects by cursus, name search — design

## Intent
Four changes the owner asked for, so more of intra can be done and seen from the dashboard.

## Goals
1. **Exams can be registered for from the Upcoming list.**
2. **The radar shows every skill of the cursus**, including the ones still at level 0.
3. **Projects on a profile are grouped by cursus**; picking a cursus shows its projects, newest result (passed or failed) on top.
4. **The search box finds students by full name** as well as by login.

## Non-goals
- Unregistering from an exam here (see Approaches).
- Searching students of other campuses by name.

## Anti-goals
- A mis-click must not register someone for an exam: registering asks for confirmation.
- The user id for any registration comes from the session, never from the request.
- Typing in the search box must not spend the 1200 requests/hour budget.

## What the 42 API allows (checked live, 7 Dec 2026)
- `POST /v2/exams/{id}/exams_users` with `exams_user[user_id]` and the person's own token → 201.
- `DELETE /v2/exams/{exam}/exams_users/{id}` → 204, but the id is only known from the POST answer:
  `GET /exams/{id}/exams_users` is 403 for both tokens and `/users/{id}/exams_users` does not exist.
- `GET /v2/cursus/{id}/skills` lists a cursus's skills (20 for 42cursus).
- Each `projects_users` entry carries `cursus_ids`.
- Names cannot be searched: `range[...]` / `search[...]` on name fields are 400.

## Approaches
**Exams.** A: register and unregister, keeping the registration id in a file on the server.
B: register only; unregister on intra. **The owner picked B**, because the app must run on
Vercel, which keeps no files, without adding storage.

**Name search.** One workable way: load the 42KL student list (2,144 people, 22 requests) once a
day, keep login and name in server memory, and match there. Asking 42 per keystroke cannot match
names at all.

## Design
- `POST /api/exams/[id]/register`, sharing the session / token / cookie handling with the event route (`src/lib/act-as-user.ts`).
- Upcoming list: an exam row has Register (with a confirmation that says undoing needs intra); once registered it shows "Unregister on intra".
- `loadSkillNames(cursusId)` cached a day; `withAllSkills` adds the missing ones at 0. If the list cannot be loaded the radar shows the person's own skills.
- `Profile.projectGroups` from `groupProjects`: 42cursus first, then most recently started cursus. The profile shows cursus tabs with counts.
- `loadDirectory()` cached a day; `matchPeople` ranks: login starts with the text, a name word starts with it, it appears anywhere. `/api/search` returns at most 8.

Designer's calls:
- The profile's skill bars list only started skills (14 empty bars add nothing); the radar shows all.
- Enter in the search box with a name typed opens the best match.
- The student list is warmed when the search box is first focused.
- On hosts with several server instances each instance loads its own list.
