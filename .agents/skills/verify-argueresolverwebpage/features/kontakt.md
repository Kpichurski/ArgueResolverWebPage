# Kontakt

App Store wysyła po pomoc na stronę główną, a polityka i regulamin podają adres do próśb o usunięcie danych. Na każdej z trzech stron jest ten sam adres e-mail, a jego domena istnieje i przyjmuje pocztę.

Przeszło na żywo: 2026-12-30, wszystkie bloki.

## Pod-funkcje

- `c-stopka` strona główna ma w stopce „Support:” i adres.
- `c-polityka` polityka podaje adres w „Contact Us”.
- `c-regulamin` regulamin podaje adres w „Contact Information”.
- `c-mailto` kliknięcie adresu otwiera list na ten sam adres, który widać.
- `c-poczta` domena adresu istnieje i ma serwery poczty.
- `c-stary` nigdzie nie ma adresów w domenie argueresolver.app, która nie jest zarejestrowana.

## Jak do tego dojść (jak użytkownik)

- „App Support” na karcie aplikacji w App Store, stopka strony głównej.
- Koniec polityki prywatności i regulaminu.

## Sterowanie

Warunki: jak w [README](README.md). Ostatni blok potrzebuje internetu (pytanie do DNS).

Stopka na telefonie i desktopie (`c-stopka`, `c-mailto`, `c-stary`):

```sh
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs view telefon
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs open /
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs see "Support: admhappread@gmail.com" --in "css=.footer-links"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs wait "[...document.querySelectorAll('a[href^=\"mailto:\"]')].map((a) => a.href + ' ' + a.innerText).join() === 'mailto:admhappread@gmail.com admhappread@gmail.com'"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs wait "!document.documentElement.outerHTML.includes('argueresolver.app')"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs wait "(document.querySelector('.footer').scrollIntoView({ behavior: 'instant', block: 'end' }), true)"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs shot kontakt-stopka-telefon
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs view desktop
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs see "Support: admhappread@gmail.com" --in "css=.footer-links"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs shot kontakt-stopka-desktop
```

Polityka (`c-polityka`, `c-mailto`, `c-stary`):

```sh
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs open /privacy.html
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs see "Email: admhappread@gmail.com" --exact --in "css=.privacy-body li"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs wait "[...document.querySelectorAll('a[href^=\"mailto:\"]')].map((a) => a.href + ' ' + a.innerText).join() === 'mailto:admhappread@gmail.com admhappread@gmail.com'"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs wait "!document.documentElement.outerHTML.includes('argueresolver.app')"
```

Regulamin (`c-regulamin`, `c-mailto`, `c-stary`):

```sh
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs open /terms.html
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs see "Email: admhappread@gmail.com" --exact --in "css=.privacy-body li"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs wait "[...document.querySelectorAll('a[href^=\"mailto:\"]')].map((a) => a.href + ' ' + a.innerText).join() === 'mailto:admhappread@gmail.com admhappread@gmail.com'"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs wait "!document.documentElement.outerHTML.includes('argueresolver.app')"
```

Czy poczta dojdzie (`c-poczta`):

```sh
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs mail
```

## Pułapki

- `mail` sprawdza domenę, a nie skrzynkę: literówki przed `@` nie wykryje. Nowy adres sprawdza właściciel, wysyłając list.
- Zmiana adresu wymaga zmiany w tym przepisie, w trzech plikach HTML i na argueresolver.com, które podaje ten sam.
