# REST API
Base URL: `http://127.0.0.1:3000/api`

The frontend and API share an origin. A successful registration or login sets an HttpOnly session cookie. Requests with bodies use `Content-Type: application/json`. Errors return `{"error":"message"}` with suitable HTTP status codes.

## Public
| Method and path | Request / purpose |
|---|---|
| GET /health | Service and demo mode status |
| GET /session | Current user (or null) |
| GET /categories | Service categories and fees |
| GET /providers | Optional q, category, location and mode query parameters |
| GET /providers/:id | Provider profile and reviews (not private contact details) |
| POST /auth/register | name, email, password, role (customer/provider), location |
| POST /auth/login | email, password |
| POST /auth/logout | {} |

## Signed-in roles
| Method and path | Role | JSON request |
|---|---|---|
| PATCH /account | Any | name, phone, location |
| GET /requests | Customer/admin | List owned/all requests with invitations |
| POST /requests | Customer | category_id, title, description, budget (integer INR estimate), location, mode, deadline (optional YYYY-MM-DD), provider_id (optional) |
| POST /requests/:id/close | Customer/admin | status (cancelled; admin may use unmatched) |
| GET /wallet | Customer | Balance, ledger and packages |
| POST /wallet/topup | Customer | coins (one listed demo package) |
| GET /provider/me | Provider | Own service profile |
| PATCH /provider/me | Provider | headline, bio, skills, experience, rate, portfolio, mode, availability, categories (array of category IDs) |
| GET /provider/inbox | Provider | All own invitations |
| POST /matches/:id/respond | Provider | status: accepted or declined |
| POST /matches/:id/connect | Customer | {} (fee calculated by server) |
| GET /connections | Any | Own connections; admin sees all |
| POST /connections/:id/complete | Customer | {} |
| POST /connections/:id/review | Customer | rating (1–5), comment |
| GET /reports | Any | Own tickets; admin sees all |
| POST /reports | Customer/provider | connection_id (optional), subject, message |
| GET /admin/overview | Admin | Stats, requests, providers, connections, reports and users |
| POST /admin/matches | Admin | request_id, provider_id |
| POST /admin/connections/:id/refund | Admin | reason |
| POST /admin/reports/:id/resolve | Admin | {} |
| POST /admin/providers/:id/verify | Admin | verified (boolean) |

Service modes: `Both`, `Online`, `On-site`. Availability: `Available`, `Busy`, `Unavailable`.

## Data model and rules

- users → profiles → provider_categories → categories
- users (customer) → requests → matches → profiles (provider)
- requests → connections (unique per request)
- connections → wallet_entries (at most one fee and one refund per connection)
- connections → reviews (at most one review)
- users → reports (optional connection reference)
- users → sessions (hashed token with expiry)

Requests are initially open; matches are pending, accepted or declined. An accepted match is not a paid introduction. A successful connection transaction checks ownership, request status, accepted match and wallet balance, inserts the connection, records a debit, marks the request connected and closes competing invitations. Marking completion permits a review. Refunds restore the original fee, change the state to refunded and suppress contact display, although previously viewed information cannot be recalled.

The wallet balance is the sum of immutable ledger entries; it is not a client-side value. Prices and provider service compensation are separate. Demo credit packages are illustrative, do not charge money and have no connection to real cash.
