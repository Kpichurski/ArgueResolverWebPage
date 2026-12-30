# Mapa weryfikacji strony ArgueResolver

Każdy plik opisuje jedną rzecz tak, jak widzi ją odwiedzający, i kroki, które ją sprawdzają. Najpierw przeczytaj [SKILL.md](../SKILL.md), potem plik, którego dotyczy zmiana.

## Warunki wyjściowe

- `verify.mjs start` wypisał „gotowe”, a `verify.mjs doctor` „OK”.
- Strona nie ma danych, kont ani zapisu, więc każdy blok zaczyna od `open` i bloki nie zależą od siebie.

## Konwencje

- Komendy uruchamiaj dosłownie, z głównego folderu repo. Cały plik: `verify.mjs recipe <plik.md>`, jeden blok: `--block N`.
- Link klikaj po nazwie, a przycisk menu na telefonie po selektorze, bo to `div` bez nazwy.
- Tekst sprawdzaj w jego miejscu (`--in "css=…"`), bo ten sam adres e-mail jest też w stopce.

## Dowód i pominięcia

- Zrzut widoku, w którym zaszła zmiana, na telefonie i na desktopie. Zrzuty trzeba obejrzeć.
- Czego nie dało się przejść, zgłoś z komendą i powodem.

## Funkcje

- [Kontakt](kontakt.md): adres e-mail na każdej stronie, który naprawdę przyjmuje pocztę.
- [Polityka prywatności](polityka.md): sekcje, TikTok, RevenueCat, data, powrót.
- [Regulamin](regulamin.md): sekcje, data, link do polityki.
- [Strona główna](strona-glowna.md): menu, karty, zrzuty, linki w stopce, menu na telefonie.
