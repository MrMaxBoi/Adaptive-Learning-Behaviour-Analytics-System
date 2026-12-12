#!/usr/bin/env bash
# Render every Chapter 4 PlantUML source into <repo>/diagrams/ (gitignored).
# Needs Java. Downloads PlantUML once into diagrams/.tools/.
# Usage: bash docs/fyp/render-diagrams.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SRC="$ROOT/docs/fyp/ch4"
OUT="$ROOT/diagrams"
JAR="$OUT/.tools/plantuml-1.2025.4.jar"
URL="https://repo1.maven.org/maven2/net/sourceforge/plantuml/plantuml/1.2025.4/plantuml-1.2025.4.jar"

mkdir -p "$OUT/.tools" "$OUT/use-case" "$OUT/activity" "$OUT/sequence" "$OUT/design" "$OUT/engine" "$OUT/wireframes"
if [ ! -f "$JAR" ]; then
  echo "Downloading PlantUML..."
  curl -sfLo "$JAR" "$URL"
fi

render() { # <output dir> <puml files...>
  local dir="$1"; shift
  java -Djava.awt.headless=true -jar "$JAR" -tpng -o "$dir" "$@"
  java -Djava.awt.headless=true -jar "$JAR" -tsvg -o "$dir" "$@"
}

render "$OUT/use-case" "$SRC/use-case-diagram.puml"
render "$OUT/activity" "$SRC"/activity/UC*.puml
render "$OUT/sequence" "$SRC"/sequence/UC*.puml
render "$OUT/design" "$SRC"/design/*.puml
render "$OUT/engine" "$SRC"/engine/E*.puml
render "$OUT/wireframes" "$SRC"/wireframes/W*.puml

echo "Rendered into $OUT:"
find "$OUT" -name '*.png' -not -path '*/.tools/*' | sort | sed "s|$ROOT/||"
