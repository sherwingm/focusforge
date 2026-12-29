# FocusForge

A free, local-first Pomodoro timer + full analytics + session-triggered website blocking. No account, no subscription, no paywalls — your data lives on your own devices.

## Quick start
1. Open `index.html` in Chrome (double-click, or bookmark).
2. First run automatically imports your bundled history (68 sessions · 74h 41m) — your Dashboard is ready immediately. To re-import later, use Settings → Data → Import StudyFoc history. Missed logging a session? Dashboard → **＋ Log past session** adds it manually (date, start time, duration, tag, note).
3. Use the Timer, Dashboard, Tasks, Settings tabs.

## Install the session-triggered website blocker (one-time, ~1 min)
1. Open `chrome://extensions` in Chrome.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** → select the **`blocker-ext`** folder inside `focusforge`.
4. On the new "FocusForge Blocker" card click **Details** → enable **Allow access to file URLs**.
5. Reload the FocusForge tab. Settings → Website blocking should now say **connected ✓**.
6. Tick **Block sites during focus sessions** and edit your domain list (one per line).

Now starting a Focus session automatically arms the blocker; Pause, Stop, Break, or session end unlock it. If the app closes unexpectedly, a failsafe alarm unlocks at the planned end time. The toolbar badge shows the minutes left.

## Phone + PC (Android)
FocusForge is installable as a PWA (Chrome → menu → **Add to Home screen / Install app**), so it works full-screen offline on Android too.

### Automatic cross-device sync (Supabase, free, zero setup)
1. Run `supabase-setup.sql` once in Supabase SQL Editor (creates `ff_sync` table + RLS + `focusforge` bucket).
2. `supabase-config.js` ships a built-in shared `defaultSyncCode`. Every device (phone PWA, laptop Chrome/Edge) uses it automatically — no links, codes or buttons to press.
3. Devices merge automatically every 30 seconds, on focus/reopen, and on every local change. Offline works normally; changes merge on reconnect.
4. The app also checks `sw.js` for a newer deploy when it resumes (and every 5 minutes while open); when a new bundled-history session is pushed, the app reloads itself once and merges it. **Settings → Data → Refresh app** forces this manually if ever needed.
5. Your data is protected by the private Sync Code (`x-ff-code` + RLS); you can still create a personal code via **Create / rotate sync code**, which overrides the built-in one on that device.

### Manual file merge (still available, no internet needed)
**Settings → Data → Export data / sync file (JSON)** on one device → **Merge from another device (JSON)** on the other. Idempotent and never loses rows (deduplicated by fingerprint).

## What's inside
- **Timer**: Focus / Short / Long / Stopwatch, +1/+5/+10 quick-add, auto-start options, chime + desktop notifications. The running timer is saved continuously, so a reload, closing the app or a phone killing the tab resumes it — a stopped session is never lost.
- **Dashboard** (100% free): today vs yesterday, last 7 days, this month vs last month, current/best streak, best day, total focus, level & XP, 12-month heatmap, per-subject donut, last-30-days bars, focus-by-hour, day-by-day history with month picker.
- **Tasks**: with tags, estimated pomodoros, +1 logging.
- **Ambient**: white/pink/brown noise sliders + YouTube/playlist embed.
- **Streaks use "study days"**: days roll over at 03:00 by default (Settings), so 1 a.m. sessions count to the evening before.

## Your data
- Stored in this browser's localStorage (key `focusforge_v1`; the live timer state is in `focusforge_timer_v1` and is added to sessions only when you stop/finish it).
- **Export data / sync file (JSON)**, **Export sessions (CSV)**, **Merge from another device (JSON)** in Settings.
- `seed-data.js` contains your StudyFoc.us history (exported from their API). Safe to delete after importing.

## Files
| File | Purpose |
|---|---|
| `index.html` | Main app |
| `styles.css`, `app.js`, `dashboard.js`, `sync.js` | UI, timer engine, analytics, merge engine |
| `seed-data.js` | Your bundled FocusForge/StudyFoc history (68 sessions) |
| `supabase-config.js`, `supabase-sync.js` | Supabase URL/key + automatic cross-device sync |
| `supabase-setup.sql` | One-time DB + read-only bucket setup |
| `blocker-ext/` | Chrome Manifest V3 website blocker extension |
| `manifest.webmanifest`, `icon-192.png`, `icon-512.png` | PWA install assets |
| `LEARN.md` | Plain-English guide to how all of this works |
| `make_icons.py` | Regenerates the icons |

## Roadmap (remaining)
- ✅ Live at https://sherwingm.github.io/focusforge/ (public repo + GitHub Pages). `git push` redeploys; Supabase remains the data-sync backend only (its domain cannot serve HTML).
- UI redesign to your taste.
- More bundled ambient sounds (CC0 loops) and presets.
- (Optional) Native Android app with auto-arming accessibility blocker — the PWA covers Android without it.
