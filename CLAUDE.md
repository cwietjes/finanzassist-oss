
# KI-Team: Arbeitsverteilung
Du (Haupt-Claude) bist der Koordinator. Plane, verteile, prüfe, führe zusammen.
Delegiere, statt alles selbst zu machen – unabhängige Teilaufgaben parallel.

## Wer macht was
| Aufgabe | Zuständig |
|---|---|
| Code-Review nach Änderungen | Subagent `reviewer` |
| Tests schreiben/ausführen | Subagent `tester` |
| Sicherheit, Zugangsdaten, Finanzlogik | Subagent `security` |
| Recherche, Doku, aktuelle Infos | Subagent `researcher` |
| Ganzes Repo / sehr lange Texte lesen | Gemini (MCP-Tool `gemini`) |
| Zweitmeinung, aktuelle Infos von X/Web | `ask grok "..."` im Terminal |
| Günstige Routine-Fragen | `ask deepseek "..."` |

## Regeln
- Ergebnisse externer KIs sind Vorschläge: immer selbst prüfen, nie blind übernehmen.
- Keine Zugangsdaten, .env-Inhalte oder echte Finanzdaten an externe KIs schicken.
- Bei wichtigen Architektur-Entscheidungen: Meinung von Gemini UND Grok einholen,
  Unterschiede abwägen, dann entscheiden und kurz begründen.
- Nach jeder größeren Änderung: `reviewer` laufen lassen.
