# AutoReg og driftsfordeling

## Status
Driftsregister, oppdrag, tilbud, svarfrist, nærmeste kvalifiserte sjåfør og sjåførvisning er implementert. Ekte data lagres i D1. Drift er kun for eieren. Drift → AutoReg har snarveier til AutoRegs livekart og kundeliste. Direkte posisjonssynk er **ikke tilkoblet**. Ingen ekte kjøretøyposisjoner eller SMS-varsler er aktivert. Nettsiden beholder eierens private tilgang.

## Det vi trenger fra AutoReg / SmartDok
- Dokumentert API for kjøretøyposisjoner, identifikatorer og tidsstempler.
- Godkjent lesetilgang til virksomhetens kjøretøydata, autentiseringsmetode og eventuelle kvoter.
- Om leverandøren tilbyr webhook eller krever polling; avklar oppdateringsfrekvens.
- Avklart kobling mellom kjøretøy-ID og sjåføren som faktisk kjører på vakten.

Ikke legg API-nøkler i nettleseren, kildekoden eller chatten. Lagre dem som serverhemmeligheter når autentiseringsmetoden er kjent. Drift bruker Værvakts egen, private eierøkt. Sjåfører får ikke Drift-tilgang automatisk.

## Vår integrasjonsbro – ikke AutoRegs native kontrakt
Serverendepunkt: `POST /api/integrations/autoreg/positions`.
Det krever `AUTOREG_BRIDGE_SECRET` som runtime-hemmelighet, og svarer 503 til den finnes. En adapter må hente data med leverandørens dokumenterte protokoll, normalisere dem og signere forespørselen. Ingen leverandør-URL eller API-autentisering er antatt.

```json
{"positions":[{"externalVehicleId":"EXAMPLE-42","lat":59.668,"lon":9.65,"recordedAt":1780000000000}]}
```

- `recordedAt` er UTC Unix-tid i millisekunder. Maks 100 oppføringer per sending, maks 40 000 tegn.
- `x-bridge-timestamp`: 13-sifret Unix-tid i millisekunder for sendingen.
- `x-bridge-signature`: `sha256=` fulgt av heksadesimal HMAC-SHA256 av `timestamp + '.' + eksakt rå JSON-body`, med brohemmeligheten.
- Signaturen godtas bare innenfor fem minutter. Repetert GPS-data er idempotent: posisjoner eldre enn eller like lagret posisjon ignoreres.
- Ukjente kjøretøy-ID-er, posisjoner over 30 minutter gamle eller over ett minutt i fremtiden ignoreres. Regionfilter: 58–62° N, 7–13° Ø.
- GPS-data gjør aldri en sjåfør ledig automatisk. Ledig/opptatt styres separat.
- Tilkoblingen er ikke bekreftet før en korrekt signert import oppdaterer et registrert kjøretøy.

## Fordeling og begrensninger
Prioritet: hasteoppdrag, deretter eldste oppdrag. Kandidater må være ledige, ha nødvendig utstyr og fersk GPS innenfor valgt radius. Rangering bruker Haversine-luftlinje; veibasert kjøretid er ikke implementert. Et aktivt tilbud reserverer sjåføren. Avslag eller utløpt svarfrist går videre til neste ikke-forsøkte kandidat når automatisk fordeling er på. Ingen kandidater gir manuell oppfølging.

Default: svarfrist 180 sekunder, GPS-alder 300 sekunder, radius 35 km. Automatisk fordeling er av i ekte drift til driftsleder aktiverer den. Alle endringer beskyttes med optimistisk versjonskontroll i én D1-oppdatering; samtidige svar kan ikke overskrive hverandre. Rolle sjekkes på serveren inne i hvert forsøk. Sjåfører ser kun egen profil, egne tilbud og relevante oppdrag. Kundeforespørsler konverteres manuelt etter adressekontroll; kansellerte forespørsler avbryter tilknyttede aktive oppdrag ved neste oppdatering.

Oppdatering og fristbehandling kjøres ved handlinger, hvert 15. sekund mens en driftsside er synlig, og ved signerte posisjonsimporter. Utløpte tilbud kan aldri godtas selv om ingen side har oppdatert dem. **En kontinuerlig bakgrunnsjobb er ikke aktivert.** For operativ drift uten åpne sider må adapteren / en autentisert bakgrunnsarbeider levere regelmessige oppdateringer. Ikke annonser garantert varsling eller en operativ bestillingstjeneste før dette og sjåførtilgang er testet.

SMS/push, priser, betaling, fakturering og ruteoptimalisering er ikke implementert. Tilbud vises i appen; sjåføren må holde siden åpen. Maks 100 sjåfører / 500 oppdrag i første versjon. Hendelsesloggen beholder siste 300 hendelser. Arkivering må utvides før disse grensene nås.

## Akseptansetest før aktivering
1. Registrer ekte sjåfør med innloggingsadresse og riktig utstyr. Koble riktig AutoReg-ID.
2. La adapteren sende en fersk signert posisjon. Bekreft kilde AutoReg og tidspunkt i driftsvisningen.
3. Send gamle, ukjente og feil-signerte oppdateringer; de må ikke endre posisjonen.
4. Sett to testførere ledig, opprett et avtalt testoppdrag og kontroller nærmeste først.
5. Avslå første tilbud, godta neste; prøv samtidig og for sent svar.
6. Kontroller navigasjon, «På vei», fullføring og kansellering.
7. Verifiser adskilte sjåførkonti og bakgrunnslevering før tjenesten åpnes for kunder.

Kart: © OpenStreetMap contributors, standard rasterfliser etter https://operations.osmfoundation.org/policies/tiles/ . Adresser: Kartverket Adresse-API, https://api.kartverket.no/adresser/v1 .

### Offentlig værside og privat drift
Overføringsendepunktet har ikke en brukersesjon. Det er deaktivert uten egen brohemmelighet og godtar bare gyldig signerte meldinger. Brukerendepunktene krever fortsatt Værvakts private eierøkt. Ingen posisjoner vises på den offentlige værsiden.
