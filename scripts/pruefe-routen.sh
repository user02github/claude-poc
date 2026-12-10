#!/usr/bin/env bash
# Prüft alle Routen in index.js mit dem Subagent routen-pruefer (headless über claude -p).
#
# Exit-Codes:
#   0 = alle Routen halten die Regel aus CLAUDE.md ein
#   1 = mindestens eine Route verletzt die Regel
#   2 = technischer Fehler (Claude nicht erreichbar, Antwort unklar …)

set -uo pipefail

# Immer im Projektordner arbeiten, egal von wo das Skript gestartet wird
cd "$(dirname "$0")/.." || exit 2

# Ohne diese Programme geht es nicht
for programm in claude jq; do
  command -v "$programm" >/dev/null || { echo "Fehler: $programm ist nicht installiert." >&2; exit 2; }
done

auftrag='Lass den routen-pruefer laufen.
Gib danach seinen Bericht aus.
Die LETZTE Zeile deiner Antwort muss genau eine dieser beiden sein:
ERGEBNIS: OK
ERGEBNIS: FEHLER'

echo "Routen werden geprüft (dauert ca. 15–30 s) …"

# Claude headless aufrufen, Antwort als JSON (haiku als Hauptagent spart Kontingent)
json=$(claude -p "$auftrag" --model haiku --output-format json 2>/dev/null)
if [ $? -ne 0 ] || [ -z "$json" ]; then
  echo "Fehler: claude -p ist fehlgeschlagen (angemeldet? → claude auth login)." >&2
  exit 2
fi

# Technischen Erfolg prüfen
if [ "$(jq -r '.is_error' <<<"$json")" != "false" ]; then
  echo "Fehler: Claude meldet einen Fehler:" >&2
  jq -r '.result // .subtype' <<<"$json" >&2
  exit 2
fi

bericht=$(jq -r '.result' <<<"$json")
kosten=$(jq -r '.total_cost_usd' <<<"$json")
dauer=$(jq -r '.duration_ms / 1000 | floor' <<<"$json")

echo
echo "$bericht"
echo
echo "(Dauer: ${dauer} s, Kosten: ${kosten} USD)"

# Ergebnis anhand der letzten Zeile auswerten
letzte_zeile=$(printf '%s\n' "$bericht" | sed '/^[[:space:]]*$/d' | tail -n 1)
case "$letzte_zeile" in
  *"ERGEBNIS: OK"*)     echo "✅ Alle Routen halten die Regel ein."; exit 0 ;;
  *"ERGEBNIS: FEHLER"*) echo "❌ Mindestens eine Route verletzt die Regel."; exit 1 ;;
  *)                    echo "⚠️  Ergebnis unklar – letzte Zeile: $letzte_zeile" >&2; exit 2 ;;
esac
