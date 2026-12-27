# FocusForge — how it all works (plain English)

## 1. What runs where

FocusForge has **no account, no server required, no paywall**. It is a set of plain files:

| File | Role |
|---|---|
| `index.html`, `styles.css` | The UI (layout + colors) |
| `app.js`, `dashboard.js` | Timer logic + charts/stats |
| `seed-data.js` | Your bundled history — 66 sessions (one-time seed) |
| `sync.js` | Merge engine — combines two data copies without duplicates or loss |
| `supabase-config.js` | Your Supabase URL + public key |
| `supabase-sync.js` | Auto-sync between devices (every 30s + on change) |
| `manifest.webmanifest`, `icon-*.png` | Android "Add to Home screen" PWA |
| `blocker-ext/` | Chrome extension that blocks sites during focus |
| `supabase-setup.sql` | One-time SQL to create the sync table + read-only storage bucket |

**Where your data lives:** Chrome's `localStorage` inside your browser profile — *not* in the folder, *not* a cookie, *not* a temp file.

---

## 2. How a browser shows a page

```
Server → bytes + headers → Chrome → builds the page on your PC
```

- Chrome receives **code**, never a pre-rendered picture.
- The header `Content-Type` tells Chrome what the bytes *mean*:
  - `text/html` → HTML parser → DOM → JS runs → timer UI appears
  - `text/plain` → text viewer → raw `<html>...` printed as text
- `X-Content-Type-Options: nosniff` = "obey the label, don't guess."
- **Same bytes, different label, different behaviour.** This is the entire difference between a **file store** (safe download locker: forces `text/plain` + `sandbox` on HTML) and a **web server** (sends `text/html` so the page runs).

---

## 3. Files vs `localStorage`

- `seed-data.js` = your bundled history baked into a JS variable `window.FOCUSFORGE_SEED`. On first launch `app.js` copies those 66 rows into `localStorage`. After that the file is disposable. New rows added to it later are auto-merged (deduped by fingerprint) on next load.
- Deleting `seed-data.js` → streak stays (data is already in `localStorage`).
- Clearing Chrome site data → streak gone (the data itself was deleted).
- Copying the folder to another device → code travels, **data does not**; dashboard shows empty, no error.
- Chrome profiles → separate `localStorage` databases even on the same PC. Google Sign-In syncs bookmarks/passwords, **not** `localStorage`.

### `localStorage` is keyed to **origin** (and browser profile)

| How you open it | URL origin | Notes |
|---|---|---|
| Double-click file | `file:///C:/...` | No PWA install, limited fetch/service-worker support |
| Local server | `http://localhost:8000` | Real web origin; PWA works |
| Hosted URL | `https://...` | Real web origin; any device |

These three origins **do not share data** — switching between them looks empty until you export/merge.

---

## 4. `localhost` and local servers

- `localhost` → `127.0.0.1` → the **loopback** address, always meaning "this same PC."
- A **server** is just a program listening on a **port** and answering HTTP requests with files.
- Setup (one command in the `focusforge` folder):
  ```powershell
  python -m http.server 8000
  ```
  then open `http://localhost:8000/index.html`. `Ctrl+C` stops it.
- On your **phone**, `localhost` means the *phone*, not your PC. Reach your PC via its LAN IP (`http://192.168.1.x:8000`, from `ipconfig`), same Wi-Fi, PC on, Windows Firewall permission). Stops working off-home or when PC sleeps.

---

## 5. What Supabase is

A company that gives you a **free, always-on backend** — so you don't have to build or pay for a server:

| Piece | Plain English | Used for |
|---|---|---|
| Postgres DB | Permanent table of rows | `ff_sync` — one row per Sync Code holding your merged data |
| Data API | Auto-generated HTTP URL for the table | `/rest/v1/ff_sync` |
| Storage | File locker (S3-style) | Uploaded app files (read-only; **cannot run HTML** — see §2) |
| Edge Functions | Small server programs | Also blocked: the `*.supabase.co` gateway forces `text/html` → `text/plain` |
| RLS | Row-level security rules | Only your private Sync Code can read your row |

Your project: `https://xhjdzmtfxndpijxnrvwe.supabase.co`

---

## 6. HTTP, headers, status codes

Three separate things:

| Thing | Meaning | Example |
|---|---|---|
| **Method** | What action the app asks for | `GET` = read, `POST` = store |
| **Status code** | How it went | `200 OK` (read succeeded), `201 Created` (row stored), `404` (not found), `403` (blocked) |
| **Body / headers** | The data + labels | JSON sessions; `apikey`, `x-ff-code`, `Prefer` |

`Prefer: resolution=merge-duplicates` = **upsert**: "if a row with this `id` already exists, update it instead of throwing a duplicate-key error." Essential because both devices write to the same row.

---

## 7. Keys & RLS — how your data stays private

Two different locks:

| Lock | Answers | Secret? |
|---|---|---|
| `anon` / `publishable` key | Which Supabase project am I calling? | **Public** — shipped in the app |
| Private **Sync Code** (`x-ff-code` header) + RLS | Which *row* am I allowed to read? | **Secret** — only you |

The RLS policy: a row is visible only if `ff_sync.id == x-ff-code`.

Verified live:
```
your code          → 200 [{"id":"...","data":{...}}]
WRONGCODE12345...  → 200 []     ← zero rows, no leak
```

---

## 8. Merging (why copy fails, why merge works)

Naive approaches both break:

```
Shared history:  A
PC adds:         B
Phone adds:      C

Append both lists → A, A, B, C   (A duplicated)
Last copy wins   → A, B          (C lost)
Merge            → A, B, C       ✓
```

`sync.js:mergeStores(a, b)` computes a **fingerprint** per session:

```
fp = hash(st | en | dur | tagId | type)
```

- Same session on both devices → same fingerprint → kept **once**.
- New session on one device → unique fingerprint → **added**.
- Sessions sorted by `st` (start time). Tags/tasks keyed by `id`, newer `updated` wins.

Result: conflict-free for append-only history — no "who wins," just a union of unique events.

---

## 9. Current state & what's left

**Working now:**
- Local app + 66 bundled sessions, 72h 41m, full dashboard
- Chrome blocker extension + PWA manifest/icons
- Supabase `ff_sync` table + RLS verified live
- `supabase-sync.js` wired in (30s poll, on focus/visibility, on every save)
- `FocusForge.zip` rebuilt with sync configured

**Pending:**
1. ✅ **One URL for the UI: https://sherwingm.github.io/focusforge/** — public GitHub repo + GitHub Pages. Supabase's domain refuses to render HTML from both Storage and Edge Functions (tested live), so GitHub serves the UI and `git push` redeploys it to every device on reload. Supabase stays purely for data sync.
2. **UI redesign** — the whole point of the next session.

**Your data never leaves your browser/device unless you use Supabase sync, and even then it's locked to your private Sync Code.**
