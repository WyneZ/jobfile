# Jobfile

Keeps every job you applied to together with its full description and the exact CV you sent.

**Stack:** NestJS, PostgreSQL (plain SQL), Angular. Hosted free on Render, Supabase and Cloudflare.

## What it does

- Records company, position, job description, link, source, dates and notes
- Stores each CV as its own version; a CV that was sent cannot be deleted
- Tracks Saved, Applied, Interview, Offer, Rejected, with a dated history
- Warns when you have applied to the same company before
- Lists applications with no reply for 7 days
- Shows how many applications each CV version took to an interview
- Exports everything to CSV
- Separate private accounts, invite code for sign-up, read-only demo account

## Run it locally

Needs Node 22.22.3+ and Docker.

```bash
docker compose up -d

cd api
cp .env.example .env         # set JWT_SECRET (openssl rand -hex 32)
npm install
npm run seed:demo            # optional sample account
npm run dev                  # http://localhost:3000

cd ../web                    # in a second terminal
npm install
npm start                    # http://localhost:4200
```

## Tests

```bash
docker compose exec db createdb -U postgres jobfile_test
cd api
TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/jobfile_test npm test
```

The tests drop and rebuild the `jobfile` schema in that database.

## Design notes

- **Isolation in the database.** `applications` points at CVs and companies through composite foreign keys `(user_id, id)`, so PostgreSQL itself rejects a link to another person's CV. Every query also filters by user.
- **Private by default.** One global guard protects every route; public ones opt out with `@Public()`.
- **Status changes are transactional.** The row is locked, updated and logged to `status_history` together.
- **CV files.** Type is checked from the file's first bytes. Files open through links that expire after two minutes.
- **Own schema.** Tables live in `jobfile`, not `public`, which Supabase's Data API exposes.
- **Dates** come from the person's device, because the server may be in another time zone.

Deployment steps (Burmese): [DEPLOY.md](DEPLOY.md)
