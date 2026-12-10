# Ankomsttid og kunde-SMS

Sjåføren kan lagre anslått ankomsttid for et eget godtatt oppdrag før ankomst.
Kunden ser tiden i «Mine forespørsler». En SMS sendes bare når sjåføren aktivt beregner og bekrefter en melding, og bare etter at Drift har aktivert leverandøren.

## Aktiver leverandør etter godkjenning
1. Opprett en Twilio Messaging Service med godkjent avsender for Norge. Bruk en API-nøkkel begrenset til behovet for meldinger der det støttes. Avklar pris, avtale om behandling av mobilnummer og hvordan test kan gjøres før drift.
2. Legg verdiene trygt i nettstedets miljø: `TWILIO_ACCOUNT_SID`, `TWILIO_API_KEY_SID`, `TWILIO_API_KEY_SECRET`, `TWILIO_MESSAGING_SERVICE_SID`. Ikke del nøklene i chat.
3. Test med et testoppdrag og et nummer som Drift har godkjenning til å bruke. `CUSTOMER_SMS_ENABLED=true` slår på avsending. Standard er av.

Når SMS er aktiv: sjåføren oppgir ca. minutter, velger «Lagre og send SMS» og bekrefter. SMS-en inneholder bare Værvakt-navnet og lokal anslått tid; levering er ikke garantert. Telefonnummeret på bestillingen sendes til leverandøren, men vises ikke for sjåføren. Kunden får ikke en SMS for hver oppdatering: ett forsøk per bestilling, maks 30 per time og 120 i løpet av et rullerende døgn. Leverandøraksept er ikke en leveringskvittering. Sjekk Twilio før manuell oppfølging ved ukjent status; portalen prøver ikke på nytt automatisk.
