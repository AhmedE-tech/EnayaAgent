# CONTEXT — Agent App (department)

> Living memory of the **Enaya Agent App** (the field agent's mobile app). Read fully at the start of every session; update at the end.
> Describes this repo only. Database is HQ ([[carwash-hq-database]]).
> Kept ~80% accurate on purpose — it adapts as we work.

---

## 0. The ritual
- **Start:** read this file, then say what you want to change.
- **End:** output updated context.md + Changelog line; save to repo `/context`, commit, push, re-upload to the Claude project.
- Manager (Claude) writes specs → OpenCode implements → Claude reviews. Skills: enaya-workflow / enaya-spec / enaya-conversation.

## 1. What this is
- Repo: `C:\Users\Admin\Documents\Enaya\Agent\EnayaAgent` (note the nested folder — project is one level down inside `Agent/`).
- The **field agent's mobile app** — the person who physically performs the wash. Android (Expo).
- **Expo / React Native + TypeScript.** `@supabase/supabase-js`. Navigation: react-navigation (bottom tabs + native stack). Video: **react-native-agora** (live streaming). Push: expo-notifications + FCM (`google-services.json`). Camera: expo-camera + expo-image-picker. Location: expo-location. Build: EAS (`eas.json`).
- Connects to the one shared HQ database (Supabase `carwash-app`, ref `mheqnihymtlyljqhxmro`). Role: `agent`.

## 2. Structure (src/)
- `services/` — **the data layer**: `supabaseClient.ts`, `agentService`, `sessionService` (core wash flow), `northCoastService`, `restaurantService`, `addonService`, `agoraService` (streaming), `locationService` + `locationTrackingService` (GPS pings), `pushService`, `notificationService`.
- `screens/`:
  - `Auth/LoginScreen`
  - `Main/` — TodayScreen (today's jobs), HistoryScreen, ProfileScreen, RestaurantScreen
  - `Session/` — SessionDetailScreen, QRVerificationScreen, LiveSessionScreen (Agora), CameraCaptureScreen (before/after photos), NorthCoastSessionDetailScreen, RestaurantSessionDetailScreen
  - `Addons/`, `Notifications/`, AvailabilityConfirmationScreen (agent daily availability prompt)
- `components/` — Button, Card, Input, Avatar, Typography, SessionItem, AddonOrderCard, **SOSButton** (agent safety).
- `contexts/AuthContext.tsx`, `hooks/` (useAgentStatusWatcher, useLocationTrackingGuard), `navigation/`, `theme/` (colors, spacing, typography), `config/agora.ts`, `utils/`.

## 3. What the agent does (the job)
- Sees **today's assigned sessions** (TodayScreen), across all three types: regular wash, North Coast, Restaurant.
- Runs the wash lifecycle: go en route → **QR verify** the car → GPS check → **live stream** (Agora) + **capture before/after photos** → complete.
- **Silent GPS tracking** during active sessions (`locationTrackingService` → `agent_location_pings`; not shown to the agent in-app; disclosure in employment contract).
- Confirms **daily availability** (AvailabilityConfirmationScreen → `agent_daily_availability`).
- Handles add-on orders assigned to them. SOS button for safety.

## 4. How it talks to the database
- All calls through `src/services/*` → Supabase RPCs / reads. Same platform conventions: RPCs for actions, never direct sensitive writes, `{success, message}` returns, try/catch + loading/empty/error states.
- ⚠️ Auth model: `getClientUserId.ts` + AuthContext — verify whether this app uses real Supabase Auth or custom auth (see the platform-wide auth question in [[carwash-hq-database]] context — it's the key to the RLS cleanup).
- Notifications: `notifications` where `target_app` contains `agent_app`. Agent-facing RPCs include the leader/agent session views and the availability/location-ping admin RPCs (see HQ context).
- Timezone Africa/Cairo.

## 5. Safety rules
- Surgical changes only; don't touch AuthContext/navigation/theme unless the task is that.
- All writes via RPC; never direct sensitive-table writes. Never rename DB columns/tables (shared schema).
- Agent must NOT see customer phone numbers where the DB hides them (several RPCs strip phone / show first name only — respect that).
- DB changes are an HQ job → produce a handoff.

## 6. Open items
- No AGENTS.md/CLAUDE.md in this repo yet — the global OpenCode skill applies; add repo AGENTS.md when convenient.
- ⚠️ `.env` and `google-services.json` are in the repo — confirm secrets aren't committed to git (check .gitignore); FCM config in google-services.json.
- context.md ~80% — deepen per screen/service as we work.

## Sources
- Read (2026-09-11): package.json, app.json, full src/ tree.

## Changelog
- **2026-09-11** — Context created for the Agent App department (Task 8). Captured Expo/RN stack, the field-agent job (today's jobs, QR verify, Agora live stream, camera capture, GPS tracking, availability, SOS), service layer, and the three session types.
