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
| GET | `/api/public/players` | svi (samo ime, bez emaila) |
| GET | `/api/public/players/{playerId}/shots` | svi (samo vreme i pogodak/promašaj, bez obrisanih) |

## Režim gledanja

Ko samo otvori aplikaciju (bez prijave) vidi statistiku svih igrača i bira igrača iz liste; osvežava se na 30 s i kad se tab vrati u fokus. Nema beleženja, brisanja, uvoza ni izvoza, a pisanje na serveru i dalje traži prijavu. „Prijava" vodi na `/login`. Statistika se računa na klijentu istim `stats.ts`. Javni endpointi nemaju ograničenje broja zahteva; razmotri rate limiting pre deploya.

## Uvoz / izvoz

Stranica „Uvoz/izvoz“ radi na lokalnoj kopiji (IndexedDB), pa radi i offline. Kod je u `frontend/src/lib/exchange/`; Excel i PDF biblioteke se učitavaju tek kad zatrebaju.

- **Izvoz:** CSV, Excel (listovi „Statistika“ i „Šutevi“), JSON i PDF (samo statistika; bez č/ć/đ jer ugrađeni PDF fontovi nemaju te znake). Trener izvozi izabranog ili sve igrače, igrač sebe.
- **Uvoz:** CSV (`,` ili `;`), XLSX, JSON. Kolone: `playerEmail` (ili `playerId`), `takenAt` (ISO 8601 ili `dd.MM.yyyy HH:mm`), `result` (pogodak/promašaj, made/miss, 1/0), opciono `id`. Red bez igrača koristi izabranog igrača (trener) ili samog igrača.
- Uvezeni šutevi se upisuju lokalno kao nesinhronizovani i idu kroz običan `sync/push`, pa server i dalje sam proverava prava. Bez `id` u datoteci id se izvodi iz sadržaja (igrač+vreme+rezultat), pa je ponovni uvoz idempotentan.

## Status

- [x] Struktura, backend, PWA, offline sinhronizacija, SSE
- [x] Uvoz (CSV, Excel, JSON) i izvoz (CSV, Excel, PDF, JSON)
- [x] **Režim gledanja (view mode):** neprijavljen posetilac vidi statistiku svih igrača, ali ne može da unosi/briše šuteve ni da uvozi/izvozi (javni endpointi samo za čitanje)
- [ ] **Mečevi** (pravi ih samo trener): dva ili više učesnika, svako gađa `x` šuteva, pobeđuje ko pogodi više; igra se do `z` pobeda.
  Nerešeno → nova runda samo za izjednačene igrače (samo oni šutiraju) sa `y` šuteva (`y < x`); ako je opet nerešeno, runda se ponavlja sa istim `y` dok neko ne pogodi više
  Trener pokreće meč i može da beleži šuteve igračima, ili ih igrači beleže sami. Šutevi iz meča ulaze i u običnu statistiku igrača
- [ ] **Statistika mečeva:** broj odigranih mečeva, pobeda i poraza, i osvojenih sesija (na serveru i klijentu, isti algoritam i testovi kao `ShotStats`)
- [ ] EF migracije umesto `EnsureCreated`, refresh tokeni, deploy
