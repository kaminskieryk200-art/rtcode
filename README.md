# RTcode Workspace

Eksperymentalny program towarzyszący RTcode: terminalowy agent i okno desktop do połączenia wybranego katalogu z telefonem. To **nie jest samodzielne środowisko AI ani pełna aplikacja RTcode**.

## Terminal

Wymagany jest Node.js 22 lub nowszy oraz dostęp do internetu. W terminalu uruchom:

```bash
npx --yes github:kaminskieryk200-art/rtcode /ścieżka/do/projektu
```

W Windows możesz zamiast ścieżki wpisać np. `"C:\\Users\\twoja-nazwa\\projekt"`. Program pokaże 64-znakowy kod. W RTcode na telefonie otwórz połączenie z komputerem i wybierz **Secure workspace / Połącz z projektem**, następnie wpisz kod. Ctrl+C zatrzymuje agenta.

## Desktop

Wydania dla Windows, macOS i Linux znajdują się w zakładce [Releases](https://github.com/kaminskieryk200-art/rtcode/releases), jeżeli zostały zbudowane i opublikowane. Nie pobieraj źródeł jako instalatora. Ta aplikacja wybiera folder i pokazuje kod połączenia; jest to wersja eksperymentalna. Wersje bez podpisu platformy mogą wymagać ręcznej zgody systemu.

Program nie uruchamia poleceń powłoki. Dostępne są lista plików oraz odczyt i zapis istniejących plików tekstowych do 64 KB. AI nie edytuje plików automatycznie. Każdy, kto pozna kod, może wysyłać żądania dostępu do folderu, dlatego traktuj kod jak hasło. Program nie przeszedł audytu bezpieczeństwa, a zabezpieczenia ścieżek mogą podlegać wyścigom. Nie wybieraj katalogów z sekretami. Przed użyciem wykonaj kopię zapasową.

## Uruchomienie ze źródeł

```bash
npm ci
npm test
npm run desktop
```

CI tworzy osobne artefakty Windows, macOS i Linux. Nie ma gwarancji podpisu ani notarizacji. Płatne API modeli są zarządzane osobno w aplikacji mobilnej. Android i RT ID nie znajdują się w tym repozytorium.

Kod: Apache 2.0. Zależności i usługi zewnętrzne mają własne warunki.
