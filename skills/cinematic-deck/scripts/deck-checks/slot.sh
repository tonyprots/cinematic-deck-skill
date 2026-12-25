#!/bin/bash
# slot.sh <command...>  - waits for one of SLOTS places (2) and runs the command: several sessions share one video card.
# quiet.sh <command...> - takes every place first, for a measurement. New captures wait until it ends.
# State is in $DECK_SLOTS (a folder in the temporary directory); places of dead processes are freed. Nested calls pass through.
{ # read whole before it runs: editing this file does not break a waiting call
[ $# -gt 0 ] || { sed -n '2,4p' "$0"; exit 2; }
[ -n "$DECK_SLOT_HELD" ] && exec "$@"
D=${DECK_SLOTS:-${TMPDIR:-/tmp}/deck-slots}; N=${SLOTS:-2}; HELD=(); mkdir -p "$D"
free() { rm -f "$1/pid"; rmdir "$1" 2>/dev/null; }
take() {
  if mkdir "$1" 2>/dev/null; then echo $$ > "$1/pid"; HELD+=("$1"); return 0; fi
  local p; p=$(cat "$1/pid" 2>/dev/null); [ -n "$p" ] && ! kill -0 "$p" 2>/dev/null && free "$1"
  return 1
}
trap 'for h in "${HELD[@]}"; do free "$h"; done' EXIT
trap 'exit 130' INT TERM
export DECK_SLOT_HELD=1
if [ -n "$QUIET" ]; then
  until take "$D/quiet"; do sleep 1; done
  for ((i = 1; i <= N; i++)); do until take "$D/$i"; do sleep .3; done; done
else
  while [ ${#HELD[@]} -eq 0 ]; do
    q=$(cat "$D/quiet/pid" 2>/dev/null)
    if [ -z "$q" ] || ! kill -0 "$q" 2>/dev/null; then for ((i = 1; i <= N; i++)); do take "$D/$i" && break; done; fi
    [ ${#HELD[@]} -eq 0 ] && { [ -z "$said" ] && said=1 && echo "slot.sh: waiting, other captures or a measurement are running" >&2; sleep 1; }
  done
fi
"$@"; exit $?
}
