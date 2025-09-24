## Hono API on Cloudflare Workers (D1)

### Setup
- Install deps: `npm install`
- Create local DB and apply migrations: `npx wrangler --config wrangler.toml d1 migrations apply QUIZ_DB --local`
- Seed local DB: `npx wrangler --config wrangler.toml d1 execute QUIZ_DB --local --file ./seed/seed.sql`
- Dev server: `npm run dev`

### Endpoints (v2)
- `GET /` → health
- `GET /questions?audience=kids|adult&difficulty=very-easy|easy|medium|hard|very-hard&category=...&locale=...&limit=20&random=true`
- `GET /questions/:id`
- `GET /questions/next?streak=N&audience=kids|adult&category=...`
- `POST /answers` → `{ questionId, chosenOptionId }` → `{ correct, explanation? }`

- Admin (Demo, ohne Auth):
  - `POST /admin/questions`
  - `PATCH /admin/questions/:id`
  - `DELETE /admin/questions/:id`

Admin create JSON example:
```json
{
  "question": "Was ist die Hauptstadt von Österreich?",
  "explanation": "Wien ist die Hauptstadt.",
  "difficulty": "easy",
  "locale": "de-DE",
  "audience": "kids",
  "category": "geographie",
  "tags": ["geographie", "europa"],
  "options": [
    {"id": "a", "text": "Wien", "isCorrect": true},
    {"id": "b", "text": "Graz", "isCorrect": false},
    {"id": "c", "text": "Linz", "isCorrect": false}
  ]
}
```

### Deploy (free tier)
1. Login: `npx wrangler login`
2. Create D1: `npx wrangler d1 create QUIZ_DB`
   - Copy `database_id` into `wrangler.toml` under `[[d1_databases]]` as `database_id`
3. Apply migrations to prod: `npx wrangler d1 migrations apply QUIZ_DB`
4. Seed (optional): `npx wrangler d1 execute QUIZ_DB --file ./seed/seed.sql`
5. Deploy Worker: `npm run deploy`

### Streak → Difficulty Mapping
- 0–2 → very-easy
- 3–5 → easy
- 6–8 → medium
- 9–12 → hard
- ≥13 → very-hard


