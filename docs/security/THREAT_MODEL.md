# OLYQA threat model (public distribution)

Assume the attacker can read this whole repository and its history, download and modify the
desktop app, call every public endpoint directly, create many Google/Firebase identities, and run
code as their *own* OS user. They cannot run code as the victim's OS user. If they can, they own
that user's data on any desktop OS, OLYQA included.

## Assets

| Asset | Owner | Why it matters |
|---|---|---|
| Founder infrastructure: Cloudflare account, Worker, D1, AI Gateway, Firebase/Google Cloud project | Founder | Spend, availability, reputation, abuse attribution |
| Server secrets (`CF_AI_GATEWAY_TOKEN`, Cloudflare API tokens, any Admin keys) | Founder | Direct control of infrastructure |
| A user's provider API keys | User | The user's money |
| A user's OLYQA Cloud session (Firebase refresh token) | User | Impersonation at the gateway |
| A user's local data: sessions, memory, projects, files | User | Privacy |
| Founder personal data: name, paths, email, notes | Founder | Privacy |

## Trust boundaries

```
 Internet ── Google OAuth / Firebase Auth (Google-operated)
    │
    ├── OLYQA Cloud Gateway (Cloudflare Worker, founder-owned) ── D1 quotas ── CF AI Gateway ── providers
    │        ▲ HTTPS + Firebase ID token + user's own provider key
    │
 Desktop (per OS user)
    ├── Electron main  (holds Firebase session, trusted gateway origin; OS-encrypted storage)
    │      ▲ IPC (preload allow-list) — main never returns tokens
    ├── Renderer       (untrusted UI; may be XSS'd by rendered content)
    └── Agent worker   (Python; reads HERMES_HOME; asks main for a short-lived ID token per call)
```

## Threats and current controls

| # | Threat | Control | Status |
|---|---|---|---|
| T1 | Secret found in repo or history | History-wide pattern scan; no founder credential found (audit §5) | Verified for the patterns scanned |
| T2 | Secret inside an installer | `scan-artifact-secrets.mjs` over extracted `app.asar`, `dist/`, update feed | Verified on the local beta.1 build |
| T3 | Forged / expired / wrong-project token at gateway | RS256 only, JWKS pinned, `iss`/`aud`/`exp`/`nbf`/`iat`/`sub` checked; `alg:none` rejected | Verified (unit tests + live probe) |
| T4 | User A reads or spends as user B | Subject comes only from the verified token; no route takes a user id; quota keyed by `sub` | Verified (unit tests) |
| T5 | Quota bypass by modifying the client | Quotas enforced server-side in one atomic D1 write; client values ignored | Verified (unit tests) |
| T6 | Quota bypass by minting identities | Anonymous Firebase identities rejected (new). **Open:** many real Google accounts still get many quotas; no per-IP or global limit | Partial (SEC-03) |
| T7 | Gateway used as an open relay for stolen provider keys | Any signed-in identity can relay any key through founder's AI Gateway | **Open (SEC-04)** |
| T8 | Compromised renderer steals tokens | Tokens never leave main; renderer can't pick OAuth client/key/project (new) | Verified (unit tests) |
| T9 | Hostile environment redirects an installed app's sign-in or gateway | Env and `.env.local` overrides ignored when `app.isPackaged` (new) | Verified (unit tests) |
| T10 | OAuth code interception | PKCE S256, random `state`, loopback `127.0.0.1` on an ephemeral port, 1-shot server | Verified (code review + unit tests) |
| T11 | Local process aborts a sign-in | Any POST or `error=` to the loopback port ends the attempt | Accepted (P3, SEC-09) |
| T12 | Another OS user reads provider keys | `%LOCALAPPDATA%` ACL | Partial: plaintext at rest until the Windows DPAPI vault ships (**SEC-01**) |
| T13 | Stolen device / backup reads provider keys | Not protected: plaintext `.env`; DPAPI vault integration in progress | **Open (SEC-01)** |
| T14 | Firebase web key abused for billable Google APIs | Depends on Google Cloud key restrictions | **Unverified, owner (SEC-02)** |
| T15 | Founder's PII published with the source | Paths/username in 23 tracked files; 107 internal notes; 58 screenshots unreviewed | **Open (SEC-06)** |
| T16 | Logout leaves a usable session | Local session deleted; refresh token not revoked server-side; ID token valid ≤1 h but never exposed | Partial (SEC-08) |
| T17 | Cost amplification on founder's Cloudflare account | Unauthenticated requests cost a Worker invocation only; JWKS refresh throttled; 1 MiB body cap. No rate limit | Partial (SEC-03) |

## Out of scope

Code running as the victim's OS user; a compromised Google or Cloudflare; prompt injection inside a
user's own agent session (covered by Hermes approvals, not this document).
