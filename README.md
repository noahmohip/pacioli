# Pacioli Server (Node + Express + SQLite)

## Features (matches your list)
1) Backend + DB (SQLite): accounts + persistent progress  
3) AI explanation endpoint (OpenAI Responses API, with heuristic fallback)  
4) Analytics endpoints (tests history + study stats)  
5) Gamification: XP + level  
6) Spaced repetition: /api/study/next + /api/study/review  
8) Teacher mode: create classes + join codes  

## Run
```bash
cd server
npm install
cp .env.example .env
npm run dev
```

## Notes
- Set OPENAI_API_KEY to enable AI explanations.
- This zip includes `pacioli-main/api-client.js` and an `account.html` page to login/register.
- Next step (if you want): wire Study/Test/Dashboard to save & load from the API automatically.
