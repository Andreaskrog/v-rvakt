# Adminvarsler
Drift → Varsler er privat. Nye kundeforespørsler har vedvarende lesestatus.
SMS-innstillinger lagres separat og kan bare endres av Drift-eier.
Admin kan velge nye forespørsler, avbestillinger og nye tilgangssøknader.
Admin kan slå av SMS eller slette nummeret. API-et viser kun de siste fire sifrene.

## Leverandør
SMS er av fra plattformen frem til godkjent leverandør og pris. Sett
TWILIO_ACCOUNT_SID, TWILIO_API_KEY_SID, TWILIO_API_KEY_SECRET,
TWILIO_MESSAGING_SERVICE_SID og til slutt DRIFT_SMS_ENABLED=true.
Mobilnummeret lagres i Drift, ikke i en miljøvariabel eller chatten.
Test med en godkjent mottaker før ordinær produksjonsbruk.

Én reservasjon per hendelse, maks fem forsøk per time og 20 per rullerende døgn.
Kun hendelsestype og lenke til Drift sendes, uten kundeopplysninger.
Forespørsel, avbestilling eller søknad lagres uavhengig av SMS-resultatet.
Leverandøraksept er ikke leveringsbekreftelse. Ingen automatisk retry.


### Test uten å opprette bestilling
Når Twilio er konfigurert og adminnummeret er lagret, bruk Drift → Varsler →
Send test-SMS. Testen kan kjøres med hendelsesvarsler avslått, og bruker bare
det lagrede nummeret. Maks én test hvert tiende minutt, innenfor felles SMS-grense.
Leverandørens aksept er ikke det samme som bekreftet levering til mobilen.
