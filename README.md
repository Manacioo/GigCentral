# GigCentral
### Every skill. Every gig. One place.

GigCentral is a functional full-stack marketplace MVP for finding local and digital gig providers. Customers submit requests, GigCentral invites suitable providers, and an accepted introduction can be unlocked using GigCoins.

## Quick start (Windows, macOS or Linux)

1. Install **Node.js 22.13 or newer** (Node 24 LTS recommended).
2. Extract the ZIP and open the `GigCentral` folder in VS Code.
3. In the integrated terminal, run:

```bash
npm start
```

4. Open **http://127.0.0.1:3000** in your browser. Do not open `index.html` directly.

There are no third-party npm dependencies, no required API keys, and no database server installation. Node's built-in SQLite module automatically creates the database and fictional demo records on the first launch. Node 22 may display an SQLite experimental-feature warning; Node 24 is recommended.

Use `npm run dev` for auto-restart when changing backend files. Stop the server with Ctrl+C. If port 3000 is occupied, change it using the environment file instructions below.

## Demo accounts

All demo accounts share the password: **GigCentral123!**

| Role | Email |
|---|---|
| Customer | customer@gigcentral.test |
| Provider (Arjun Menon, plumber) | provider@gigcentral.test |
| Administrator | admin@gigcentral.test |

The login modal has one-click role buttons. These accounts, profile details, verification markers and contact information are fictional. Do not use demo credentials in a public deployment.

### Try the core business flow

1. Log in as the demo customer, who starts with 200 demo GigCoins.
2. Open **My requests**. A sample plumbing request has an accepted provider.
3. Select **Connect · 20 GC** and confirm. The wallet becomes 180 GC and the provider's demo contact information appears under Connections.
4. Submit a new custom gig from Explore or My requests. Sign out and open the admin demo account.
5. In **Requests**, choose a suitable provider and send an invitation. (For a specific provider chosen by the customer, an invitation is created automatically.)
6. Sign in as that provider to accept or decline from **Gig invitations**. For the seeded plumber, use the provider demo button. Other seeded providers follow the emails provider2@gigcentral.test through provider8@gigcentral.test with the same demo password (see backend/db.js for the names).
7. Sign in again as the customer, confirm the accepted connection using GigCoins, and open the contact details.
8. Mark work complete, leave a rating, and optionally submit a support ticket.
9. Sign in as admin to review the ticket and issue an eligible coin refund.

Top-ups are simulations: selecting a package adds fictional credits. No real transaction occurs.

## Included features

### Customer
- Registration, login, logout and secure session cookies.
- Search by provider name, skills, category, location and online/on-site mode.
- Provider profiles, skills, verification markers, availability, pricing estimates and reviews.
- General/custom gig requests and direct provider requests.
- Request status and provider acceptance tracking.
- GigCoins balance, demo top-up packages and transaction history.
- Explicit connection confirmation with the cost shown before deduction.
- Contact information unlocked after accepted, paid connections.
- Completion, ratings, review and support tickets.

### Provider
- Registration, service profile creation and editing.
- Multiple service categories, skills, bio, experience, typical rate, service mode and availability.
- Incoming invitations, accept/decline, confirmed contacts and performance overview.
- Account/contact and support settings.

### Admin
- Marketplace statistics, users, providers and requests.
- Suggested providers by category and mode with location/verification priority.
- Manual dispatch, unmatched request closure and verification toggle.
- Connections, refunds and support ticket resolution.

### Backend
- JSON REST API and role-based authorization.
- Password hashes with unique salts (scrypt); HttpOnly SameSite cookies; hashed session tokens.
- Parameterized SQL queries, input validation and same-origin mutation checks.
- SQLite relational database with constraints and transaction-based wallet ledger.
- Server-side fee calculation, sufficient balance validation, single connection per request and duplicate-refund prevention.
- Persistent data; repeatable automated API tests.

## Technology and architecture

This MVP uses **HTML, CSS, JavaScript** for the responsive frontend, **Node.js HTTP** for the backend, and **SQLite** for persistent data. It is intentionally dependency-free and served from a single origin. No React, Express, cloud database, or payment provider is required. The backend's REST API can later be connected to React/Next.js, React Native, Express or a production database.

```
GigCentral/
├── frontend/
│   ├── index.html       Application entry point
│   ├── app.js           View rendering, navigation, API calls, forms
│   └── styles.css       Responsive marketplace and dashboard styling
├── backend/
│   ├── server.js        API routes, security, matching and business logic
│   └── db.js            SQLite schema, queries, seed data and wallet helpers
├── tests/
│   └── workflow.test.js End-to-end API and security checks
├── docs/
│   ├── API.md           Endpoint reference
│   └── PRODUCTION.md    Launch and extension checklist
├── .env.example         Environment variable template
├── .gitignore
├── package.json
└── README.md
```

The `data/` folder is generated during execution, and is intentionally not included in the ZIP.

## Configuration

Copy `.env.example` to `.env` and modify as needed, then start:

```bash
node --env-file=.env backend/server.js
```

Default location: `./data/gigcentral.sqlite`. Default host: `127.0.0.1`. Set `PORT=3001` if 3000 is in use. Database paths are relative to the current working directory unless absolute.

To reset fictional data, stop the server, delete the entire generated `data/` directory (this deletes your local test data), and restart. For non-demo mode use a **different database path**, `DEMO_MODE=false`, and set a new strong administrator password and email before the first launch. Demo credits, profiles and credentials will not be seeded. Live coin purchasing is disabled.

## Tests

Run from the project root:

```bash
npm test
```

The automated tests start real HTTP servers on temporary ports, with isolated SQLite databases. They exercise account and role permissions, direct and admin matching, accepted-only contact unlock, insufficient balance, ledger debits, duplicate charges/refunds, completed-work reviews, provider onboarding, tickets, simulated top-ups, persistence, and separation of demo/non-demo payment modes. Test records never modify your application database. A frontend smoke test also executes the route templates with a DOM stub against real API responses; full visual/browser testing remains a manual QA step.

## Launch limitations

This is a locally runnable MVP, not an audited production system. Top-ups are simulated, matching uses rule-based suggestions plus manual decisions (not AI), and invitations appear in-app (no email, SMS or WhatsApp integration). The actual gig price is negotiated separately; provider payouts, escrow and real money payments are not implemented. The verification toggle is an administrative marker, not identity verification. See `docs/PRODUCTION.md` for the items required before accepting real money or real customers.
