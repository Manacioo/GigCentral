# Production launch checklist

This archive implements the startup's core connection-fee workflow. Do not use the demo system for live customers or payment acceptance without completing these steps.

## Payments
- Decide the GigCoins policy: platform-only, non-transferable credits usable for GigCentral's own connection fees. Do not make credits withdrawable or use them for worker payouts unless the regulated payment structure is separately assessed.
- Integrate a suitable authorized payment gateway with server-side orders, signed webhook verification, replay protection and idempotency. Credit the ledger only after verified successful payment; never trust a client success callback.
- Track paid/bonus credits, INR consideration, refunds, tax invoices, settlement and credit liabilities separately from the coin ledger.
- Consult qualified Indian legal/accounting advice regarding platform fees, consumer rules, tax, data protection, gig-worker/aggregator obligations and payment regulation before launch.

## Real operations
- Add email/phone verification, password recovery, actual provider identity and trade/qualification checks, clear verification scope, and periodic revalidation.
- Add notification delivery through email, SMS or WhatsApp with provider opt-in, delivery retries and template controls.
- Add clear service terms, support SLAs, transparent fees/refund policy, consent for contact sharing, complaint escalation and worker/customer safety procedures.
- Add availability expiry, moderation, abuse controls and provider service-area logic.
- Validate density and response time in a limited launch city before expanding; collect customer and worker feedback.

## Infrastructure and security
- Use a fresh non-demo database and never expose demo accounts or top-up routes. Set a strong unique administrator password before the first non-demo launch. When HTTPS is configured, set SECURE_COOKIES=true and ensure the public host/origin are preserved by the proxy.
- Replace the in-memory login throttle with distributed rate limits and add monitoring, audit logs, backups, secret rotation and a security review.
- Add email verification, credential recovery, account deletion/retention workflows, granular admin permissions and stronger password policies.
- Test simultaneous transactions, payment idempotency, access controls, reconciliation, accessibility and mobile UX in real browsers.
- Consider PostgreSQL and migrations for a multi-instance deployment; SQLite is suited to this single-server MVP.
- Add search ranking, notifications, data exports and metrics only as usage validates their need.

## Later product stages
- Intelligent matching (requirements extraction and relevance ranking) with accountable human override.
- Provider subscriptions and clearly labeled featured profiles.
- Business accounts, bulk gig requests and repeat hiring.
- Mobile clients and multilingual onboarding.
- Genuine revenue and cost reporting based on verified money receipts—not demo coin balances.
