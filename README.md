# Basket Pong

Beleženje šuteva (pogodak/promašaj) po igraču: procenat, nizovi, statistika po danu i ukupno.
Offline-first PWA (React + IndexedDB) sa sinhronizacijom i osvežavanjem uživo (Server-Sent Events), backend .NET 10 + PostgreSQL.

## Nalozi

| Uloga | Šta može |
|---|---|
| **Igrač** (`Player`) | Beleži šuteve samo sebi, vidi svoju statistiku. Može sam da se registruje. |
| **Trener** (`Coach`) | Bira igrača kome beleži, vidi sve igrače, pravi naloge igračima. Prvi trener se pravi iz `Seed:*` podešavanja. |

## Pokretanje (razvoj)

```bash
docker compose up -d db                                  # PostgreSQL na 5432
cd backend && dotnet run --project src/BasketPong.Api    # API na http://localhost:5080
cd frontend && npm install && npm run dev                # PWA na http://localhost:5173 (proxy /api → 5080)
```

Ili sve u Dockeru: `docker compose up --build` (API na 5080).

Podrazumevani trener (promeni u `appsettings.json` / env): `trener@basketpong.local` / `Trener123!`.

## Arhitektura

- **Šutevi su append-only.** Id (GUID) pravi klijent, pa je slanje idempotentno; jedina izmena posle upisa je brisanje (soft delete). Nema konflikata.
- **Sinhronizacija:** klijent šalje lokalne izmene na `POST /api/sync/push`, zatim povlači `GET /api/sync/pull?since=<kursor>`.
  Server dodeljuje svakoj izmeni rastući `Version` iz Postgres sekvence pod advisory lock-om, tako da kursor nikad ne preskoči red.
- **Uživo:** `GET /api/events/stream` (SSE, JWT u `?access_token=`). Server javlja `shots-changed`, klijent tada radi pull.
  Pri (ponovnom) povezivanju šalje `hello`, pa klijent nadoknadi propušteno. Broker je u memoriji (jedna instanca); za više instanci → Redis ili `LISTEN/NOTIFY`.
- **Statistika** se računa istim algoritmom na serveru (`BasketPong.Domain/Stats/ShotStats.cs`) i klijentu (`frontend/src/lib/stats.ts`); testovi su isti.

## API

| Metod | Putanja | Ko |
|---|---|---|
| POST | `/api/auth/login`, `/api/auth/register` | svi |
| GET | `/api/auth/me` | prijavljen |
| GET/POST | `/api/players` | trener |
| POST | `/api/sync/push` | prijavljen (igrač samo za sebe) |
| GET | `/api/sync/pull?since=&limit=&playerId=` | prijavljen |
| GET | `/api/stats/{playerId}?tz=Europe/Belgrade` | igrač za sebe, trener za sve |
| GET | `/api/events/stream` | prijavljen (SSE) |

## Status

- [x] Struktura, backend, PWA, offline sinhronizacija, SSE
- [ ] Uvoz (CSV, Excel, JSON) i izvoz (CSV, Excel, PDF, JSON)
- [ ] EF migracije umesto `EnsureCreated`, refresh tokeni, deploy
