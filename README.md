# BloodBridge Server

REST API for **BloodBridge**, a blood donation platform that connects donors with people in need of blood in Bangladesh.

- **Live API:** https://bloodbridge-ss-ub5j.vercel.app
- **Live site (client):** https://bloodbridge-cs.vercel.app
- **Client repository:** https://github.com/saedamim/bloodbridge-cs

## Key Features

- **JWT authentication** with role-based access control (admin, volunteer, donor)
- **Blocked users** cannot create requests, donate or pay; role and status are read from the database on every request
- **User management:** profile update, block / unblock, make volunteer / admin, pagination and status filter
- **Donation requests:** create, edit, delete, public pending list, private details, donate (`pending → inprogress`), finish or cancel (`inprogress → done / canceled`)
- **Role rules:** donors manage their own requests, admins manage all, volunteers can view all and update status only
- **Donor search** by blood group, district and upazila (public)
- **Locations API** with all districts and upazilas of Bangladesh
- **Funding** with Stripe payments; the amount is verified with Stripe on the server
- **Admin / volunteer stats:** total donors, total funding, total requests, status breakdown, daily / weekly / monthly request chart data
- **AI chatbot** for basic blood donation questions (Anthropic or Gemini) with a healthcare disclaimer and rate limiting

## Tech Stack and npm Packages

| Package | Use |
|---|---|
| express | HTTP server and routing |
| mongodb | Database driver (MongoDB Atlas) |
| jsonwebtoken | JWT verification |
| stripe | Payments |
| cors | Cross-origin access for the client |
| dotenv | Environment variables |
| nodemon (dev) | Auto reload in development |

## Project Structure

```
api/                 Vercel serverless entry
scripts/             Helper scripts (make-admin)
src/
  config/            env and database connection
  middlewares/       auth (JWT, role, status), rate limit, error handler
  modules/           auth, users, donation-requests, funding, stats, chatbot, locations
  data/              districts and upazilas (nuhil/bangladesh-geocode)
```

## Getting Started

```bash
npm install
cp .env.example .env   # then fill in the values
npm run dev
```

### Environment Variables

| Name | Description |
|---|---|
| `PORT` | Server port (default 5000) |
| `MONGODB_URI` | MongoDB connection string |
| `DB_NAME` | Database name |
| `CLIENT_URL` | Allowed client origin(s), comma separated |
| `JWT_SECRET` | Secret shared with the client to sign / verify JWTs (HS256) |
| `STRIPE_SECRET_KEY` | Stripe secret key |
| `STRIPE_WEBHOOK_SECRET` | Signing secret (`whsec_...`) of the Stripe webhook that points to `/funding/webhook` |
| `AI_PROVIDER` | `anthropic` or `gemini` |
| `AI_API_KEY` | AI provider key |
| `AI_MODEL` | Optional model override |

### Create an admin

Register on the website, then run:

```bash
npm run make-admin -- your@email.com
```

## Authentication

Send `Authorization: Bearer <jwt>` on private routes. The JWT is signed by the client with the shared `JWT_SECRET` and must contain `email`. The server loads the user from the `user` collection (created by Better Auth in the client), so the role and status always come from the database.

## API Overview

| Route | Access |
|---|---|
| `GET /auth/me`, `GET/PATCH /users/me` | logged in |
| `GET /users`, `PATCH /users/:id/status`, `PATCH /users/:id/role` | admin |
| `GET /donation-requests/public` | public (pending only) |
| `GET /donation-requests/my`, `GET /donation-requests/my/recent` | logged in |
| `GET /donation-requests` | admin, volunteer |
| `POST /donation-requests` | active user |
| `GET /donation-requests/:id` | logged in |
| `PATCH/DELETE /donation-requests/:id` | owner or admin |
| `PATCH /donation-requests/:id/donate` | active user |
| `PATCH /donation-requests/:id/status` | owner, admin, volunteer |
| `GET /donors/search` | public |
| `GET /locations/districts`, `GET /locations/upazilas` | public |
| `GET /funding`, `POST /funding/checkout`, `POST /funding/confirm`, `POST /funding/create-payment-intent`, `POST /funding` | logged in |
| `POST /funding/webhook` | Stripe only (signature checked) |
| `GET /stats`, `GET /stats/requests-chart` | admin, volunteer |
| `POST /chatbot` | public (rate limited) |

## Deployment (Vercel)

1. Push the repository to GitHub and import it in Vercel.
2. Add every variable from the table above in **Settings → Environment Variables**.
3. In MongoDB Atlas, allow `0.0.0.0/0` under Network Access.
4. Set `CLIENT_URL` to the deployed client URL (no trailing slash).
5. In Stripe, add a webhook for `https://<server>/funding/webhook` with the events `checkout.session.completed` and `checkout.session.async_payment_succeeded`, then save its signing secret as `STRIPE_WEBHOOK_SECRET` and redeploy.
