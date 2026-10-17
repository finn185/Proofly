# Proofly — UX & Screen Guidelines (v4)

[← README](../README.md) · [Canonical Flow](CREATE_PROJECT_FLOW.md)

## 1. UX principles

**Three steps:** **Paste URL → Create Project → Share Link → Live Review**. No technical setup wizard, domain verification, screenshot switch or fake green READY. Owner should not need to know what DNS/CSP/SDK is to get a link.

## 2. Sitemap

| Screen | Route sample | Job-to-be-done |
| --- | --- | --- |
| Marketing | `/`, `/features`, `/how-it-works`, `/login`, `/register` | Explain + onboard |
| Dashboard | `/dashboard` | Projects/issues |
| New Project | `/projects/new` or dialog | URL, optional name → Create |
| Project Success | `/projects/:id/created` | **Copy link immediately**, status `PROBING`/`READY` |
| Project Details | `/projects/:id` | Website URL, status badge, Copy/Retry/Edit URL, Issues |
| Review Portal | `/r/:shareToken` | Guest live Browse/Inspect/Comment once READY |
| Issue detail | `/projects/:id/issues/:issueId` | Metadata, anchor, comments, lifecycle |
| Approval | `/approval/:invitationToken` | Review scoped fix and decide |
| Settings | `/projects/:id/settings` | Rename, change URL, rotate link, archive |

## 3. New Project design

- Single input `Website URL` (example `https://example.com`), optional `Project name` with auto-suggest after paste; no slug complexity by default.
- CTA `Create Project` once; disable while saving, retain input on 422/5xx; no success banner until API 201 DB commit.
- No step `Verify website`, no DNS TXT instructions, no manual "Choose Preview Method", no prompts to install SDK.

### Project created

Success header `Your project is ready to share` with copyable `/r/{opaqueToken}` and button `Open Review`; below status component `Checking if your website supports live review…` when PROBING. Copy Link available immediately. Owner can Copy Link later from Project Details using authorized API; do not pretend slug itself is an access token. Rotating regenerates/revokes the old link.

## 4. Review host layout

Topbar có version selector V1/V2/V3 và Current/History; Versions là tab P0 riêng theo [VERSIONING](VERSIONING.md). Chuyển version giữ nguyên chiều rộng website, xử lý draft và không hiển thị live hiện tại giả làm lịch sử. Full rail sáu tab, core bốn tab.

```text
┌────────────────────────────────────────────────────────────────┐
│ ABC Shoes  · /products  · Live status  Browse | Inspect | Comment │
├────────────────────────────────────────────────────────────────┤
│  ISOLATED PROXY PREVIEW — FULL WIDTH                     Tools │
│  Live DOM, same-route navigation                     Feedback │
│  Inline editing + contextual toolbar                  Changes │
│  Rail: Tools, Feedback, Changes, Versions, Pages, Activity    │
│  Header: Compare + People; Style popover at selection        │
└────────────────────────────────────────────────────────────────┘
```

- `Browse` interacts with supported public GET site links; pointer overlay doesn't block browse.
- `Inspect` ưu tiên full-width; rail 6 tab Tools/Feedback/Changes/Versions/Pages/Activity, bốn tab đầu P0. Icon + nhãn ngang ngắn, badge rõ, một overlay mở; Style tại selection, Compare header, avatar stack mở People. Assets hoãn. Cursors, remote selection, Follow, shared drafts và reconnect P1 theo [REALTIME_COLLABORATION](REALTIME_COLLABORATION.md). Không resize iframe hoặc mất draft khi toggle.
- `Comment` place pin/rectangle anchored to current route/context; before leaving unsaved draft warn.
- Loaded preview is iframe of **proxy URL** on separate site, not original site iframe; parent bridge by checked postMessage.

## 5. Status + error UX (no fallback)

| Status or error | Owner | Guest |
| --- | --- | --- |
| `PROBING` | Checking live website… / Copy link / Retry disabled during active probe | Preparing live review… |
| `READY` | Ready / Open Review / Share | Live preview toolbar enabled after SDK handshake |
| `TEMPORARY_ERROR` | Cannot reach website right now / Retry | Temporarily unavailable; try again later |
| `UNSUPPORTED` | Unsupported site or resource; detail / Edit URL | This website can't be reviewed live in Proofly |
| `DISABLED` | Review disabled / restore if permitted | Review unavailable |
| `INVALID_WEBSITE_URL` | Inline field error before saving | N/A |
| `PROXY_DESTINATION_BLOCKED` | Invalid/unsafe URL or resource; no network fetch | Not supported |
| `PROXY_SESSION_EXPIRED` | Offer Refresh session if grant valid | Reload to reconnect |
| `REVIEW_LINK_EXPIRED` | Rotate link | Link expired, ask owner |
| `SDK_HANDSHAKE_FAILED` | Retry probe/debug | Live review unavailable |

No "Upload screenshot" as alternative; no iframe of upstream. When live frame fails unexpectedly, disable new context-dependent feedback actions and don't show an outdated page as live.

## 6. Accessibility / responsive / honest progress

Keyboard focus, ARIA labels, proper contrast, screen reader status for Loading/Saved/Failed. Review portal desktop-first, responsive sidebar. Distinguish `project created`, `proxy connection READY`, and `guest SDK READY`; success of one is not proof of others. Do not hide errors or fake issue persistence. Guest error messages must not reveal internal target IP/DNS or secrets.
