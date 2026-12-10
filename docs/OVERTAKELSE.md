# Værvakt: oppsett, pilot og overtakelse

## 1. Opprett private ressurser

Opprett et privat Git-repo i riktig selskap og legg inn pakken. Opprett en **ny, separat** Cloudflare Worker og D1 for test. Kjøper kan gjøre dette i egne kontoer. Ikke del personlige kontoer. Hold nettlesertilgang bak Cloudflare Access eller et annet godkjent tilgangslag før et testdomene åpnes. Testoppsettet ber ikke søkemotorer indeksere siden; dette erstatter ikke tilgangskontroll.

Konfigurer disse variablene lokalt i terminalen eller i en godkjent byggjobb. På Windows bruker PowerShell `$env:NAVN = 'verdi'`.

- `VAERVAKT_WORKER_NAME`: unikt navn på Worker for miljøet.
- `VAERVAKT_D1_NAME`: navnet på den nye databasen.
- `VAERVAKT_D1_ID`: ID-en Cloudflare gir den nye databasen.
- `VAERVAKT_STAGE`: `test` (standard) eller `production`. Kun sett produksjon etter godkjenning.
- `VAERVAKT_DRIFT_USERNAME`: ny eierbruker, standard `admin`.
- `VAERVAKT_AI_MODEL`: valgfri Workers AI-modell som støtter JSON Schema. La stå tom i første bygg. Avklar databehandling og kostnader i eierens konto før aktivering.

Generer og bygg deretter med målkonfigurasjon:

```sh
pnpm release:config
export VAERVAKT_WRANGLER=wrangler.release.json
pnpm build
```

På PowerShell: `$env:VAERVAKT_WRANGLER = 'wrangler.release.json'`. Kontroller at byggets `dist/server/wrangler.json` peker til **testdatabasen**. Sjekk planen med `pnpm exec wrangler deploy --dry-run --config dist/server/wrangler.json`. Deretter kan deres operatør migrere den nye databasen og publisere til test-Worker:

```sh
pnpm exec wrangler d1 migrations apply DB --remote --config wrangler.release.json
pnpm exec wrangler deploy --config dist/server/wrangler.json
```

Ingen offentlig Worker-adresse eller forhåndsvisningsadresse aktiveres av release-konfigurasjonen. Sett opp et kontrollert testdomene og adgang hos Cloudflare før dere deler lenken. Behold offentlig værtilgang som egen beslutning for produksjon. Gjennomgå CSP for værkortets tillatte vertsdomener hvis Værvakt skal vises hos andre enn Bryn.

## 2. Sett eier og velg integrasjoner

- Sett `DRIFT_SETUP_OWNER_EMAIL` som hemmelighet i riktig Worker. Kjør `pnpm owner:token` lokalt for en ny engangskode. Sett bare tilhørende `DRIFT_SETUP_TOKEN_DIGEST` og `DRIFT_SETUP_TOKEN_EXPIRES` som Worker-hemmeligheter. Gi engangskoden direkte til riktig eier via godkjent kanal. Eier bruker siden **/drift/passord**; ikke legg hemmeligheten i Git eller i en URL som deles. Tøm oppsettshemmelighetene etter bruk. Sett egen `CUSTOMER_RATE_SECRET` før offentlig pilot.
- **AI:** bruk Workers AI-bindingen på konsernets/produktets konto, og sjekk at den valgte modellen passer [Workers AI JSON Mode](https://developers.cloudflare.com/workers-ai/features/json-mode/). Test et offentlig tekstforslag. Det må aldri publiseres automatisk. Det er en global grense på 20 forsøk per UTC-døgn og 30 sekunder mellom forsøk. Forhåndsvis og gjennomgå alle forslag, også med ord som kan omgå den enkle tekstkontrollen.
- **AutoReg, SMS og Vipps:** hold av/uten nøkler i første pilot. Aktivér ett om gangen med godkjent tilgang, egne nøkler og fungerende ende-til-ende-prøve. Ikke lov live sporing, utsendinger eller betalingsflyt på grunnlag av at det finnes kode. Værdata hentes separat fra AI.
- Appen bruker eierstyrt Drift og egne sjåførkontoer. For utrulling på tvers av avdelinger: velg én installasjon/database per selskap, eller bygg og test avdelingsroller og dataskille før dere bruker en felles database. Første pilot er for én avdeling med én eier.

## 3. Godkjenn pilot med fiktive data

1. Bekreft værvisning, snøstatus, datakilder og oppdateringstid. Kontroller at utkallsgrensa ikke er offentlig.
2. Opprett ny Drift-eier og test innlogging, utlogging, sjåførinvitasjon, feil tilgang og sesjonsutløp.
3. Gå gjennom ett testoppdrag: forespørsel, prisgodkjenning, kundens svar, tildeling, på vei, fremme og ferdig. Se at sjåføren kun ser oppdrag vedkommende skal se. Ingen ekte kundevarsler.
4. Endre forsidetekst i redaktøren. Bekreft at forhåndsvisning ikke publiserer, og at tidligere versjon kan gjenopprettes. Gjenta med AI hvis aktivert.
5. Ta og gjenopprett en sikkerhetskopi i test. Avtal hvem som følger med på feil, driftskostnader og tilgang. Gjennomfør sikkerhets- og personverngjennomgang før ekte adresser, telefonnumre eller bilder brukes.

## 4. Lanser og klargjør overtakelse

Avklar skriftlig hvilke rettigheter og ressurser som følger med: kildekode, navn, domene, grafikk, dokumentasjon og eventuelle overgangstjenester. Før overdragelse: sjekk rettigheter i arbeidsforholdet og vilkår for værdata, kart, foto og integrasjoner. Kundedata følger ikke automatisk med, og ligger ikke i pakken. Informer og avtal håndtering, oppbevaring og eventuelt uttrekk før en faktisk migrasjon.

Behold dagens side til testmiljøet er godkjent. Flytt DNS og eventuelle tillatte data som et eget steg med backup, plan for å gå tilbake og navngitt teknisk eier. Kjøper skal kunne bygge, publisere og gjenopprette systemet fra sine egne kontoer. Dette er et godkjenningspunkt, ikke noe som er gjennomført ved å motta pakken.

### Offisiell teknisk dokumentasjon

- [Cloudflare: publisering fra Git](https://developers.cloudflare.com/workers/ci-cd/)
- [Cloudflare: D1-migrasjoner](https://developers.cloudflare.com/d1/reference/migrations/)
- [Cloudflare Workers AI: JSON Mode](https://developers.cloudflare.com/workers-ai/features/json-mode/)
