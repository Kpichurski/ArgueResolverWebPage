# Polityka prywatności

Strona, do której prowadzą aplikacja i App Store. Mówi, co wychodzi z telefonu, do kogo i kiedy, i musi się zgadzać z kodem aplikacji.

Przeszło na żywo: 2026-12-30, wszystkie bloki.

## Pod-funkcje

- `p-sekcje` 16 sekcji w stałej kolejności, od „Introduction” do „Contact Us”.
- `p-data` data ostatniej zmiany pod tytułem.
- `p-tiktok` TikTok na iPhonie i iPadzie od wersji 1.0.10 tylko po zgodzie na śledzenie, a po odmowie nic.
- `p-android` starsze wersje iOS wysyłają dane do TikToka bez pytania, a Android nie wysyła mu nic.
- `p-imiona` imiona rozmówców wpisane w aplikacji idą na serwer i do OpenAI, mogą też być w powiadomieniu; polityka nigdzie nie mówi, że imion nie ma.
- `p-revenuecat` RevenueCat dostaje identyfikatory urządzenia i adres IP.
- `p-powrot` „Back to ArgueResolver” i „Terms of Service” prowadzą na właściwe strony.
- `p-krotki` adres bez `.html` też działa.

## Jak do tego dojść (jak użytkownik)

- Aplikacja: ekran zgody w onboardingu, ustawienia i paywall otwierają `/privacy.html`.
- „Privacy Policy” na karcie aplikacji w App Store i w stopce każdej strony.

## Sterowanie

Warunki: jak w [README](README.md).

Treść (`p-sekcje`, `p-data`, `p-imiona`, `p-tiktok`, `p-android`, `p-revenuecat`):

```sh
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs view telefon
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs open /privacy.html
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs list "css=.privacy-body h2" "Introduction" "Information We Collect" "AI Processing and Third-Party AI Providers" "Your Consent Before Anything Is Sent" "Equal Protection by Our Providers" "Other Services We Use" "What We Never Do" "How We Use Your Information" "Data Sharing and Disclosure" "Data Security" "Data Retention and Deletion" "App Permissions" "Children's Privacy" "Your Rights" "Changes to This Privacy Policy" "Contact Us" --only
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs see "Last updated: December 30, 2026" --exact --in "css=.last-updated"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs see "the app lets you enter names for the speakers in a recording" --in "css=.privacy-body p"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs see "the speaker names you enter, and any message you type into the AI chat" --in "css=.privacy-body li"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs see "Its text can include a speaker name you entered." --in "css=.privacy-body li"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs see "stores your transcripts, the speaker names you enter, analyses" --in "css=.privacy-body li"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs see "deletes its recording, transcript, speaker names, analysis, and chat history" --in "css=.privacy-body p"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs gone "No name, email address"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs gone "collect your name"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs see "starting with app version 1.0.10, TikTok receives data only if you allow tracking when asked" --in "css=.privacy-body li"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs see "If you decline, the app sends nothing to TikTok, and no feature is limited." --in "css=.privacy-body li"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs see "Earlier iPhone and iPad versions that include TikTok send this kind of data whenever the app is used" --in "css=.privacy-body li"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs see "The Android app sends no data to TikTok." --in "css=.privacy-body li"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs see "On iPhone and iPad it also receives other device identifiers and your IP address" --in "css=.privacy-body li"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs wait "([...document.querySelectorAll('.privacy-body li')].find((l) => l.innerText.startsWith('RevenueCat')).scrollIntoView({ behavior: 'instant', block: 'start' }), scrollBy({ top: -90, behavior: 'instant' }), true)"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs shot polityka-tiktok-telefon
```

Przejścia (`p-powrot`, `p-krotki`):

```sh
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs view desktop
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs open /privacy
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs see "Privacy Policy" --exact --in "css=h1"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs open /privacy.html
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs click "← Back to ArgueResolver"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs url /index.html
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs click "Privacy Policy"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs url /privacy.html
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs click "Terms of Service"
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs url /terms.html
.agents/skills/verify-argueresolverwebpage/scripts/verify.mjs errors
```

## Pułapki

- Zielony przepis znaczy, że zdania są na stronie, a nie że są prawdziwe. Po zmianie w aplikacji (nowa usługa, nowe dane) porównaj politykę z jej kodem.
- Zmiana treści wymaga nowej daty w `privacy.html` i w tym przepisie.
- Zdanie o Androidzie jest prawdziwe, dopóki SDK TikToka nie dostanie tam własnego App ID. Do wersji 1.0.13 apka podawała mu numer z App Store, a SDK wymaga nazwy pakietu i bez niej samo się wyłącza. Włączenie TikToka na Androidzie wymaga zmiany tego zdania w tym samym wydaniu.
