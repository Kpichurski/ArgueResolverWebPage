# Regulamin

Warunki korzystania z aplikacji, dostępne ze stopki każdej strony. Aplikacja iOS sama otwiera regulamin Apple, a nie ten.

Przeszło na żywo: 2026-12-30, wszystkie bloki.

## Pod-funkcje

- `r-sekcje` 19 sekcji w stałej kolejności, od „Introduction” do „iOS App Store Specific Terms”.
- `r-data` data ostatniej zmiany pod tytułem.
- `r-polityka` oba linki do polityki w treści prowadzą na `/privacy.html`.
- `r-powrot` „Back to ArgueResolver” wraca na stronę główną.

## Jak do tego dojść (jak użytkownik)

- „Terms of Service” w stopce strony głównej i polityki.

## Sterowanie

Warunki: jak w [README](README.md).

Treść i przejścia (`r-sekcje`, `r-data`, `r-polityka`, `r-powrot`):

```sh
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs view desktop
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs open /
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs click "Terms of Service"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs url /terms.html
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs list "css=.privacy-body h2" "Introduction" "Acceptance of Terms" "Description of Service" "User Accounts" "Subscription Services" "In-App Purchases" "Free Trial" "Refund Policy" "User Conduct" "Intellectual Property" "Mediation Accuracy and Limitations" "Privacy" "Disclaimers" "Limitation of Liability" "Termination" "Changes to Terms" "Governing Law" "Contact Information" "iOS App Store Specific Terms" --only
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs see "Last updated: December 30, 2026" --exact --in "css=.last-updated"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs shot regulamin
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs click "css=.privacy-body a[href='privacy.html']" --nr 1
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs url /privacy.html
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs open /terms.html
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs click "css=.privacy-body a[href='privacy.html']" --nr 2
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs url /privacy.html
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs open /terms.html
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs click "← Back to ArgueResolver"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs url /index.html
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs errors
```

## Pułapki

- Plany i ceny w „Subscription Services” (Monthly, Annual, Lifetime) nie istnieją w aplikacji, która sprzedaje plan tygodniowy i roczny. To znany błąd treści, przepis go nie ocenia.
