# Vipps-betaling – klargjort, ikke aktivert

## Flyten som er bygget
- Driftsleder registrerer **avtalt totalpris**, inkludert eventuelle avgifter, på et fullført oppdrag som er koblet til en kundeforespørsel.
- Kunden ser beløpet under Mine forespørsler og velger Betal med Vipps.
- Serveren oppretter en WALLET / WEB_REDIRECT-betaling via ePayment API. Kunden godkjenner i Vipps. Ingen kort- eller BankID-data lagres i appen.
- Godkjent reservasjon trekkes først etter serverkontroll av at oppdraget er fullført. «Betalt» vises kun når GET payment bekrefter hele capturedAmount i NOK med riktig referanse og beløp. Returlenken alene er aldri bevis på betaling.
- Opprettelse og trekk har stabile idempotensnøkler. En databaselås hindrer parallelle forespørsler. Prisen låses før første eksterne API-kall; timeout gjenbruker samme referanse, ikke ny belastning.
- Kunden kan oppdatere status; aktiv returvisning kontrollerer hvert tiende sekund. Signerte webhooks støttes. Tilbakemeldinger henter alltid status direkte fra Vipps og stoler ikke på betalingsstatus fra nettleseren eller webhook-body.
- Avbrutt / utløpt / fullt kansellert betaling kan få ny forespørsel fra driftsleder. Betalte eller refunderte oppdrag kan ikke få ny belastning med denne flyten. Delvise oppgjør krever manuell kontroll.

Ingen produksjonsnøkler er lagt inn. Ingen avtale er inngått, konto opprettet, betalingsforespørsel sendt eller penger trukket av utviklingsarbeidet. Testene bruker isolert SQLite og simulerte API-svar.

## Må avklares
Hvilken virksomhet er selger og betalingsmottaker: Bryn Bydrift, Krog Entreprenør eller en annen? Bruk riktig virksomhets godkjente Vipps MobilePay-avtale for nettbetaling/ePayment. Ikke bruk privat Vipps eller et tilfeldig Vipps-nummer som API-integrasjon. Bekreft prisrutine, selgeropplysninger, kundevilkår og kvitterings-/regnskapsrutine før lansering. Denne visningen er betalingsstatus, ikke en komplett regnskapsfaktura.

## Serverinnstillinger
Legges inn som Sites runtime-hemmeligheter; aldri send hemmelige nøkler i chat, kildekode, nettleser eller logger.

| Nøkkel | Verdi |
|---|---|
| VIPPS_ENVIRONMENT | `test` først; deretter eksplisitt `production` |
| VIPPS_CLIENT_ID | Sales unit client_id |
| VIPPS_CLIENT_SECRET | Sales unit client_secret |
| VIPPS_SUBSCRIPTION_KEY | Ocp-Apim-Subscription-Key |
| VIPPS_MSN | Merchant Serial Number, 4–10 sifre |
| VIPPS_MERCHANT_NAME | Riktig selgernavn, vises kunden |
| VIPPS_SITE_ORIGIN | `https://kongsbergvaer.ovaltitan2.chatgpt.site` |
| VIPPS_WEBHOOK_SECRET | Hemmeligheten fra registrering av webhook |
| VIPPS_WEBHOOK_URL | Nøyaktig offentlig HTTPS-adresse registrert hos Vipps |
| VIPPS_LIVE_ENABLED | Kun `true` etter fungerende produksjonsoppsett og akseptansetest |

Betalingen lagrer miljø og MSN ved opprettelse. Endret miljø / MSN kan ikke brukes på gamle, påbegynte betalinger. En ikke-påbegynt pris kan lagres på nytt etter konfigurasjon. Testmodus merkes tydelig og bruker bare `https://apitest.vipps.no`. Produksjon bruker `https://api.vipps.no`.

## Webhook og privat Site
Mottaker i appen: `POST /api/payments/webhook`.
Nettstedet er fremdeles eierprivat. Vipps kan ikke logge inn med ChatGPT. Derfor er **ingen direkte callback registrert eller operativ**. Før live aktivering må en godkjent offentlig reléadresse settes opp som videresender eksakt rå body, Authorization, x-ms-date og x-ms-content-sha256 til det private Site-et med separat Sites-tjenestetilgang i `OAI-Sites-Authorization`. Ikke erstatt Vipps sin Authorization-header med tjenestetokenet. HMAC kontrolleres mot original offentlig `VIPPS_WEBHOOK_URL` og hemmeligheten fra Vipps. Reléet må ikke logge betalingsdata eller hemmeligheter, og må levere korrekt retry-/HTTP-status.

Alternativt må en avklart hosting-/tilgangsløsning la Vipps nå en offentlig, signaturbeskyttet callback. Ikke endre nettstedets deling eller eksponer driftsdata bare for å få callback til å virke. Sjåfør- og kundetilgang må også settes opp separat.

Registrer relevante ePayment-hendelser via Vipps Webhooks API etter at offentlig mottaker er tilgjengelig, og lagre hemmeligheten. Signaturen kontrollerer rå body, HTTP-metode, path/query, dato og host. Ugyldig signatur og dato eldre enn fem minutter avvises. Gjentatte hendelser er ufarlige fordi API-status gjenleses og capture bruker samme idempotensnøkkel.

Refusjoner og manuell frigivelse håndteres i Vipps-systemet foreløpig. Appen støtter status for hel/delvis refusjon og kansellering, men tilbyr ingen egen refusjonsknapp. Kontroller tilgjengelige operatørverktøy ved konto-oppsett. Automatisk bakgrunnsavstemming uten webhook er ikke aktivert.

## Før produksjon
1. Bekreft selger, korrekt salgssted og ePayment-avtale.
2. Legg inn testnøkler sikkert; lagre en avtalt testpris på fullført testoppdrag.
3. Test reell Vipps-testapp: godkjenning, avbrudd, utløp, nettverksbrudd og gjentatte klikk.
4. Verifiser at kunden ikke kan lese andres oppgjør eller endre beløp; driftsleder kan ikke starte betaling på vegne av en annen kunde.
5. Test webhook-levering når kunden lukker nettleseren, korrekt HMAC, retry og avstemming av refusjon.
6. Kontroller selgerinfo, vilkår og regnskaps-/kvitteringsrutine; behold private tilganger til drift.
7. Bytt til produksjonsnøkler og aktiver først når alle punktene er verifisert. Ingen ekte prøvebelastning utføres uten eksplisitt autorisasjon.

## Kilder
Offisiell dokumentasjon lest 8. november 2026:
- https://developer.vippsmobilepay.com/docs/APIs/epayment-api/quick-start/
- https://developer.vippsmobilepay.com/api/epayment/
- https://developer.vippsmobilepay.com/docs/APIs/epayment-api/api-guide/concepts/
- https://developer.vippsmobilepay.com/docs/APIs/webhooks-api/request-authentication/

Validering: `node scripts/test-vipps.mjs` verifiserer beløp i øre, status, tilgang, duplikatsikring, prislås, transaksjonslås, signatur, feil referanse og produksjonssperre. Det erstatter ikke en ende-til-ende-test med et ekte Vipps-testsalgssted.
