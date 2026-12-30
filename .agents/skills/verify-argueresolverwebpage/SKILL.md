---
name: verify-argueresolverwebpage
description: Weryfikacja na żywo strony ArgueResolver (statyczny HTML na GitHub Pages, strona główna, polityka prywatności, regulamin i kontakt) na lokalnym serwerze i w osobnym wyciszonym Chrome, ze zrzutami jako dowodem. Użyj, zanim zgłosisz zmianę w tej stronie jako gotową, i gdy trzeba coś na niej sprawdzić na żywo.
---

# Weryfikacja strony ArgueResolver

Strona to trzy pliki (`index.html`, `privacy.html`, `terms.html`), jeden `styles.css` i jeden `script.js`, bez budowania. Prowadzą do niej linki z aplikacji (polityka) i z App Store (Support, Privacy Policy), dlatego najważniejsze są treść polityki i działający kontakt. Wszystko robi jeden skrypt, z dowolnego checkoutu tego repo:

```sh
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs --help
```

## Uruchomienie

```sh
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs doctor
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs start
```

- Gotowe, gdy wypisze `gotowe: http://127.0.0.1:<port>`. Serwer i Chrome zostają włączone. Port to 8794 albo następny wolny.
- Serwer czyta pliki z tego checkoutu przy każdym żądaniu, więc po zmianie w HTML, CSS albo JS wystarczy `open`.
- Zachowuje się jak GitHub Pages: `/privacy` oddaje `privacy.html`, wielkość liter w nazwach ma znaczenie (dysk Maca jej nie pilnuje), brak pliku to 404.
- Drugi `start` w tym samym checkoucie odmawia. Inny worktree dostaje własny port, folder i Chrome.
- Potrzebne: Node 22+, Google Chrome (inne miejsce: zmienna `CHROME`). Bez instalowania pakietów i bez plików spoza gita.

## Co wychodzi na zewnątrz

| Dokąd | Jak przebieg to odcina |
| --- | --- |
| Google Fonts (`fonts.googleapis.com`, `fonts.gstatic.com`) | Chrome przebiegu łączy się tylko z tym komputerem, więc zrzuty mają font systemowy zamiast Inter |
| Linki do argueresolver.com i `mailto:` | nic się nie wysyła, `links` sprawdza ich zapis, a nie cudzą stronę |
| DNS | tylko `mail` pyta o serwery poczty domeny adresu kontaktowego; niczego nie wysyła |

Strona nie ma analityki, formularzy ani API (`trackEvent` w `script.js` tylko pisze do konsoli).

## Doctor

`doctor` niczego nie zmienia (błędy, które strona zgłosiła wcześniej, dopisuje do logu przebiegu). Przed startem sprawdza Node, Chrome i pliki, po starcie: czy serwer przebiegu żyje, czy port oddaje ten checkout i czy Chrome pokazuje stronę. Uruchom go po każdej niespodziance.

## Sterowanie

Gotowe przepisy są w [features/README.md](features/README.md). Cały plik naraz, a na koniec wszystkie strony w trzech widokach:

```sh
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs recipe kontakt.md
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs recipe polityka.md
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs recipe regulamin.md
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs recipe strona-glowna.md
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs smoke
```

Pojedyncze kroki: `open /privacy.html`, `view telefon`, `look`, `click "<nazwa linku>"` albo `click "css=…"`, `see`, `gone`, `list`, `count`, `url`, `shot`, `errors`.

### Twoja zmiana

Przepisy sprawdzają to, co było, więc ich zielony wynik nic nie mówi o nowym zdaniu ani nowym linku. Przejdź zmianę własnymi krokami, na telefonie i na desktopie, także w drugą stronę: czy starego tekstu już nie ma, dokąd prowadzi link, czy wraca się z podstrony. Na przykład nowe zdanie w polityce:

```sh
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs view telefon
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs open /privacy.html
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs see "delivers the notification telling you an analysis is ready" --in "css=.privacy-body li"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs gone "argueresolver.app"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs wait "([...document.querySelectorAll('.privacy-body li')].find((l) => l.innerText.includes('TikTok')).scrollIntoView(), true)"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs shot moja-zmiana
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs links
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs errors
```

Nowa podstrona: dopisz ją do `PAGES` i do `own` w `smoke` w `scripts/verify.mjs`, a jej przepis do `features/`. Prawdziwości zdań polityki skrypt nie sprawdzi: porównaj je z kodem aplikacji (co i kiedy wysyła) i napisz w raporcie, z czym porównałeś.

## Dowód

- Zrzuty, log Chrome i serwera są w `.verify/runs/<czas>/` w głównym checkoucie, także gdy pracujesz w worktree. Obejrzyj zrzuty.
- `errors` na końcu: żadnych błędów skryptów ani nieudanych zapytań od startu przebiegu.
- Przebieg jest lokalny. To, co widzą ludzie i Apple, zmienia się dopiero po wypchnięciu do `main` (GitHub Pages, do około 10 minut).

## Sprzątanie

```sh
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs stop
```

Zamyka serwer i Chrome tego checkoutu po PID i czasie startu, a także przebiegi, których worktree już nie istnieje. Przebiegu innego istniejącego worktree nie rusza. Dowody zostają. Uruchom też po nieudanej próbie.

## Skrypty pomocnicze

- `scripts/verify.mjs`: wszystko powyżej. Kod 0 to spełniony warunek, 1 to porażka z powodem.
- `scripts/browser.mjs`: sterownik Chrome ze wzoru zespołu, z jedną zmianą: rozmiar widoku trzyma osobny proces („Zmiana wobec wzoru” w kodzie), który kończy się razem z Chrome.

## Zasady zespołu

- Repo jest publiczne, a workflow wysyła na stronę cały jego folder: w skillu, przepisach i commicie nie może być sekretów, prywatnych ścieżek ani zrzutów (`.verify/` jest w `.gitignore`).
- Produkcja tylko do odczytu: bez wypychania do `main` bez zgody właściciela, bo to od razu publikacja.
- Chrome tylko osobny i wyciszony, własny serwer na wolnym porcie, zamykany po PID.
- W raporcie napisz, co sprawdzone, a czego nie.

## Gdy mapa się nie zgadza

Nowa sekcja, zmieniony adres albo pułapka: popraw plik w `features/` w tym samym diffie co HTML. Nowa podstrona to nowy plik.
