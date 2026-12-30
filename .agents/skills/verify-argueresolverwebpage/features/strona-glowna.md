# Strona główna

Przedstawia aplikację: menu, sześć kart z funkcjami, pięć zrzutów ekranu, sekcja pobierania i stopka. Na telefonie menu chowa się pod przyciskiem z trzema kreskami.

Przeszło na żywo: 2026-12-30, wszystkie bloki.

## Pod-funkcje

- `g-karty` sześć kart w stałej kolejności.
- `g-zrzuty` pięć różnych zrzutów aplikacji, wszystkie wczytane.
- `g-menu` pozycje menu przewijają do swojej sekcji, 80 px pod górną krawędź.
- `g-menu-telefon` na telefonie menu otwiera się dotknięciem, a zamyka po wyborze i klawiszem Escape.
- `g-linki` żaden link ani obrazek na trzech stronach nie prowadzi donikąd, także obrazek podglądu dla mediów społecznościowych.

## Jak do tego dojść (jak użytkownik)

- Adres strony, „App Support” w App Store, „Home” i „Back to App” z podstron.

## Sterowanie

Warunki: jak w [README](README.md).

Treść i menu na desktopie (`g-karty`, `g-zrzuty`, `g-menu`):

```sh
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs view desktop
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs open /
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs list "css=.feature-card h3" "AI Mediation" "Fair Solutions" "Guided Communication" "Agreement Tracking" "Private & Secure" "Multiple Scenarios" --only
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs wait "[...document.querySelectorAll('.screenshots-grid img')].filter((i) => i.naturalWidth > 0).map((i) => i.src.split('/').pop()).join() === '01.png,02.png,03.png,04.png,05.png'"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs list "css=.nav-menu a" "Features" "Screenshots" "Download App" --only
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs click "Features"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs wait "Math.abs(document.querySelector('#features').getBoundingClientRect().top - 80) < 5"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs shot karty-desktop
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs click "Screenshots"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs wait "Math.abs(document.querySelector('#screenshots').getBoundingClientRect().top - 80) < 5"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs errors
```

Menu na telefonie (`g-menu-telefon`):

```sh
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs view telefon
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs open /
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs count "css=.nav-menu a" 0
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs click "css=.nav-toggle"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs list "css=.nav-menu a" "Features" "Screenshots" "Download App" --only
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs shot menu-telefon
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs press Escape
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs count "css=.nav-menu a" 0
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs click "css=.nav-toggle"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs click "Screenshots"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs wait "Math.abs(document.querySelector('#screenshots').getBoundingClientRect().top - 80) < 5"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs count "css=.nav-menu a" 0
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs errors
```

Linki i obrazki (`g-linki`):

```sh
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs links
```

## Pułapki

- Przyciski „App Store” i „Google Play” w sekcji pobierania mają `href="#"` i nic nie otwierają, a kliknięcie zgłasza błąd skryptu. To znany błąd strony: `links` nazywa go osobno i przepuszcza tylko te dwa przyciski. Po naprawie usuń je z `KNOWN_DEAD` w `scripts/verify.mjs` i dopisz krok, który sprawdza oba adresy.
- Nie klikaj tych przycisków w przepisie: `errors` będzie potem pokazywać błąd do końca przebiegu.
- Przewijanie jest płynne, więc na pozycję czekaj przez `wait`, a nie od razu rób zrzut.
