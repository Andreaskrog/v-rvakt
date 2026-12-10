# Værvakt · selvstendig test- og overtakelsespakke

Værvakt samler lokalt vær, snøstatus, prisforespørsler, Drift og sjåførportal. Denne kopien bygges og kjøres uten ChatGPT Sites. Ingen kundedata, driftsøkter, kontonøkler eller private driftsmålinger er levert. Produksjonssiden er ikke endret.

## Kom i gang

For utvikleren: Node.js 24 og pnpm fra versjonen i `package.json`. Koden redigeres i vanlig editor, f.eks. VS Code.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm verify:standalone
pnpm test:core
```

`verify:standalone` kjører appen som en lokal Worker mot en tom D1-database, uten eksterne kontoer. Den påfører migrasjonene og tester forsiden, inngangene til begge portalene og redaktørens autentisering, publisering og tilbakeføring. Den bruker en fiktiv eierøkt.

For å se appen lokalt i nettleseren, påfør først migrasjonene lokalt og start så utviklingsserveren:

```sh
pnpm exec wrangler d1 migrations apply DB --local --config wrangler.local.json
pnpm dev
```

Drift bruker sikre øktcookies. Test reell innlogging på et skjermet HTTPS-testdomene hvis lokal nettleser ikke godtar dem. Ikke svekk cookie-krav for å få det til å virke.

## Rediger uten ChatGPT

- **Kode og utforming:** VS Code og privat Git. Kjør tester før ny publisering.
- **Forsiden:** Drift → **Åpne nettredaktøren**. Eier kan endre tittel, ingress og synlighet for veiværkortet og lokale værstasjoner, se forhåndsvisning og publisere. Tidligere versjon kan kopieres tilbake som utkast og deretter publiseres. Snøstatus, varsler, priser, betaling, tilgang og utkallsgrenser kan ikke endres av redaktøren.
- **AI-støtte er valgfri og av som standard.** Når Workers AI er konfigurert, lager den kun tekstforslag og forslag til de to visningsvalgene. Ingen automatisk publisering. Bruk bare offentlig innhold; ikke lim inn kundeopplysninger. Ingen kundedata hentes av redaktøren. Når AI er av, kan eier redigere manuelt.

## Før pilot eller salg

Les [overtakelse og pilot](docs/OVERTAKELSE.md). Sett opp en isolert testversjon på egne kontoer først. Vis og test med fiktive oppdrag. Flytt ikke dagens domene, kundedata eller drift før godkjent prøvekjøring og avtalt overtakelse.
