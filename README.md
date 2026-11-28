# RTcode CLI 0.3.0 — wydanie przedpremierowe

Samodzielny interaktywny terminal RTcode. **To wydanie pozwala na sparowanie, ale nie zapewnia jeszcze zdalnego sterowania komputerem ani pracy w tle.** Połączenie nie jest aktywne po zamknięciu programu: gateway, automatyczne ponawianie i QR nie zostały wydane. Nie używaj go jako agenta zdalnego dostępu.

## Instalacja

Zainstaluj Node.js 22 lub nowszy, a następnie:

```sh
npm install -g 'github:kaminskieryk200-art/rtcode#v0.3.0-alpha.4'
rtcode
```

W Windows PowerShell polecenie jest takie samo. W programie `/login` loguje do RT ID, `/connect` tworzy ośmiocyfrowy kod na dwie minuty. W aplikacji Android RTcode **0.6.1** zaloguj się do tego samego RT ID, otwórz Connect computer i użyj „Sparuj CLI”. Porównaj dodatkowy numer na telefonie i komputerze, potwierdź tylko gdy jest taki sam. Parowanie zapisuje się na obu urządzeniach, lecz nie oznacza aktywnego połączenia. `/devices` pokazuje parowania zapisane na komputerze; `/revoke ID` usuwa lokalny klucz komputera (nie czyści zapisu na telefonie). Poprzedni APK 0.5.8 i stary agent 64-znakowy używają innego mechanizmu.

Po `/login` CLI odczytuje aktywnego dostawcę i klucz zapisane na tym samym RT ID — bez parowania. Dane są szyfrowane na serwerze; operator serwera może je odszyfrować. CLI pobiera aktualną konfigurację przy każdej wiadomości. `/logout` usuwa lokalną sesję. Parowanie służy wyłącznie do przyszłych funkcji sterowania, których gateway nie jest jeszcze gotowy. Własne ustawienia środowiska mają pierwszeństwo.

Opcjonalne zmienne konfiguracji to `RTCODE_API_KEY` i `RTCODE_MODEL`, opcjonalnie `RTCODE_API_URL` (API zgodne z OpenAI). `/stop` przerywa żądanie po stronie klienta; dostawca może je mimo to rozliczyć.

## Ważne ograniczenia bezpieczeństwa

Kod nie przeszedł niezależnego audytu. Sesja RT ID i klucze parowania komputera są zapisane w plikach użytkownika, nie w systemowym pęku kluczy. Unix stosuje uprawnienia katalogu 0700 i plików 0600; Windows zależy od istniejących uprawnień folderu (ACL nie są konfigurowane automatycznie). Telefon zapisuje niewyciągalny klucz WebCrypto w IndexedDB, ale nie gwarantujemy użycia Android Keystore ani trwałości na każdym WebView. Nie korzystaj na współdzielonym koncie systemowym. Nie udostępniaj kodu parowania i nie potwierdzaj różnych numerów. Po utracie dostępu do urządzenia usuń parowanie i zabezpiecz konto RT ID.

APK 0.6.1 podpisano tym samym nowym certyfikatem co 0.5.8, lecz nie sprawdzono na fizycznym telefonie. Zawartość `android/` w repozytorium to zasoby WebView, nie kompletny projekt Android. Kod Apache 2.0; usługi i zależności zewnętrzne mają własne warunki.
