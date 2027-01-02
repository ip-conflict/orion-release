#!/bin/bash
# Accende il drone su un'istanza ORION in container: MediaMTX accanto al programma, le porte RTMP, SRT e
# WebRTC aperte nel firewall, il segreto fra i due. Vedi "Il drone" nel manuale tecnico.
#   sudo scripts/docker/attiva-drone.sh <nome> [porta-rtmp] [porta-webrtc] [porta-srt]
#   sudo scripts/docker/attiva-drone.sh --elenco
# Senza porte tiene quelle già date all'istanza, o prende le prime libere da 1935 (TCP), 8189 (UDP) e 8890 (UDP).

set -euo pipefail

QUI=$(cd "$(dirname "$0")" && pwd)
# L'agente lo lancia con i file presi dall'immagine in servizio, della stessa versione dell'istanza.
SORGENTE="${ORION_DRONE_SORGENTE:-$QUI}"
BASE="${ORION_BASE:-/srv/orion}"
errore() { echo "ERRORE: $*" >&2; exit 1; }

# Le porte riservate stanno nel .env di ogni istanza: è lì che le altre le leggono.
if [ "${1:-}" = "--elenco" ]; then
    [ "$(id -u)" -eq 0 ] || errore "Va lanciato con sudo."
    printf '%-24s %-12s %-12s %-12s\n' ISTANZA RTMP/TCP WEBRTC/UDP SRT/UDP
    for env in "$BASE"/*/.env; do
        [ -f "$env" ] || continue
        r=$(sed -n 's/^ORION_DRONE_PORTA_RTMP=//p' "$env"); w=$(sed -n 's/^ORION_DRONE_PORTA_WEBRTC=//p' "$env")
        s=$(sed -n 's/^ORION_DRONE_PORTA_SRT=//p' "$env")
        printf '%-24s %-12s %-12s %-12s\n' "$(basename "$(dirname "$env")")" "${r:-drone spento}" "${w:-}" "${s:-}"
    done
    exit 0
fi

NOME=${1:-}; RTMP=${2:-}; WEBRTC=${3:-}; SRT=${4:-}
[[ $NOME =~ ^[a-z0-9][a-z0-9-]{1,30}$ ]] || errore "Uso: $0 <nome> [porta-rtmp] [porta-webrtc] [porta-srt]"
[[ -z $RTMP || $RTMP =~ ^[0-9]+$ ]] && [[ -z $WEBRTC || $WEBRTC =~ ^[0-9]+$ ]] && [[ -z $SRT || $SRT =~ ^[0-9]+$ ]] || errore "Le porte sono numeri."
[ -z "$SRT" ] || [ "$SRT" != "$WEBRTC" ] || errore "SRT e WebRTC usano tutte e due UDP: servono due porte diverse."
for p in $RTMP $WEBRTC $SRT; do [ "$p" -ge 1024 ] && [ "$p" -le 65535 ] || errore "Le porte vanno da 1024 a 65535."; done
[ "$(id -u)" -eq 0 ] || errore "Va lanciato con sudo."
DIR="$BASE/$NOME"
[ -f "$SORGENTE/drone-converti.sh" ] || errore "In $SORGENTE manca drone-converti.sh: usa attiva-drone.sh della stessa versione di ORION dell'istanza."
[ -f "$DIR/.env" ] && [ -f "$DIR/orion.env" ] || errore "L'istanza $NOME non c'è in $DIR."
DOMINIO=$(sed -n 's/^DOMAIN_NAME=//p' "$DIR/orion.env")
UID_ISTANZA=$(sed -n 's/^ORION_UID=//p' "$DIR/.env")
[ -n "$DOMINIO" ] && [ -n "$UID_ISTANZA" ] || errore "Nel .env o in orion.env mancano DOMAIN_NAME o ORION_UID."

# Una porta è libera se non è del drone di un'altra istanza e sull'host nessuno ci ascolta già. WebRTC e SRT
# sono tutte e due UDP: una porta data a una non va all'altra, nemmeno in un'altra istanza.
UDP='ORION_DRONE_PORTA_(WEBRTC|SRT)'
prima_libera() {
    local porta=$1 chiavi=$2 opzioni=$3
    while grep -qsxE "($chiavi)=$porta" "$BASE"/*/.env || ss "$opzioni" "sport = :$porta" | grep -q .; do porta=$((porta + 1)); done
    echo "$porta"
}
PRIMA_RTMP=$(sed -n 's/^ORION_DRONE_PORTA_RTMP=//p' "$DIR/.env")
PRIMA_WEBRTC=$(sed -n 's/^ORION_DRONE_PORTA_WEBRTC=//p' "$DIR/.env")
PRIMA_SRT=$(sed -n 's/^ORION_DRONE_PORTA_SRT=//p' "$DIR/.env")
[ -n "$RTMP" ] || RTMP=$PRIMA_RTMP
[ -n "$WEBRTC" ] || WEBRTC=$PRIMA_WEBRTC
[ -n "$SRT" ] || SRT=$PRIMA_SRT
if [ -z "$RTMP" ] || [ -z "$WEBRTC" ] || [ -z "$SRT" ]; then command -v ss > /dev/null || errore "Manca ss (pacchetto iproute2): senza non si sa quali porte sono libere."; fi
[ -n "$RTMP" ] || RTMP=$(prima_libera 1935 ORION_DRONE_PORTA_RTMP -ltnH)
[ -n "$WEBRTC" ] || WEBRTC=$(prima_libera 8189 "$UDP" -lunH)
if [ -z "$SRT" ]; then
    SRT=$(prima_libera 8890 "$UDP" -lunH)
    # La WebRTC appena scelta non è ancora nel .env: se è proprio questa, si va avanti.
    [ "$SRT" != "$WEBRTC" ] || SRT=$(prima_libera $((SRT + 1)) "$UDP" -lunH)
fi

occupata() { command -v ss > /dev/null && ss "$2" "sport = :$1" | grep -q .; }
[ "$RTMP" = "$PRIMA_RTMP" ] || ! occupata "$RTMP" -ltnH || errore "Sull'host qualcosa ascolta già sulla porta $RTMP/TCP: scegline un'altra."
[ "$WEBRTC" = "$PRIMA_WEBRTC" ] || ! occupata "$WEBRTC" -lunH || errore "Sull'host qualcosa ascolta già sulla porta $WEBRTC/UDP: scegline un'altra."
[ "$SRT" = "$PRIMA_SRT" ] || ! occupata "$SRT" -lunH || errore "Sull'host qualcosa ascolta già sulla porta $SRT/UDP: scegline un'altra."

# Un'altra istanza con le stesse porte non partirebbe: lo si dice prima.
for altra in "$BASE"/*/.env; do
    [ "$altra" = "$DIR/.env" ] && continue
    grep -qsx "ORION_DRONE_PORTA_RTMP=$RTMP" "$altra" && errore "La porta $RTMP è già del drone di $(basename "$(dirname "$altra")"): scegline un'altra."
    grep -qsxE "($UDP)=$WEBRTC" "$altra" && errore "La porta $WEBRTC è già del drone di $(basename "$(dirname "$altra")"): scegline un'altra."
    grep -qsxE "($UDP)=$SRT" "$altra" && errore "La porta $SRT è già del drone di $(basename "$(dirname "$altra")"): scegline un'altra."
done

install -m 644 "$SORGENTE/compose.yaml" "$DIR/compose.yaml"
install -m 644 "$SORGENTE/mediamtx.yml" "$DIR/mediamtx.yml"
install -m 644 "$SORGENTE/drone-converti.sh" "$DIR/drone-converti.sh"
mkdir -p "$DIR/drone/registrazioni" "$DIR/drone/registro"
chown "$UID_ISTANZA:$UID_ISTANZA" "$DIR/drone" "$DIR/drone/registrazioni" "$DIR/drone/registro"
chmod 700 "$DIR/drone" "$DIR/drone/registrazioni" "$DIR/drone/registro"

imposta() {
    local chiave=$1 valore=$2
    if grep -q "^$chiave=" "$DIR/.env"; then sed -i "s|^$chiave=.*|$chiave=$valore|" "$DIR/.env"; else echo "$chiave=$valore" >> "$DIR/.env"; fi
}
grep -q '^ORION_DRONE_SEGRETO=' "$DIR/.env" || imposta ORION_DRONE_SEGRETO "$(openssl rand -hex 24)"
imposta COMPOSE_PROFILES drone
imposta ORION_DRONE_HOST "$DOMINIO"
imposta ORION_DRONE_PORTA_RTMP "$RTMP"
imposta ORION_DRONE_PORTA_WEBRTC "$WEBRTC"
imposta ORION_DRONE_PORTA_SRT "$SRT"
imposta ORION_DRONE_SRT yes
imposta ORION_DRONE_SRT_ASCOLTO 0.0.0.0
chmod 600 "$DIR/.env"

if command -v ufw > /dev/null; then
    if [ -n "$PRIMA_RTMP" ] && [ "$PRIMA_RTMP" != "$RTMP" ]; then ufw delete allow "$PRIMA_RTMP/tcp" > /dev/null || true; fi
    if [ -n "$PRIMA_WEBRTC" ] && [ "$PRIMA_WEBRTC" != "$WEBRTC" ]; then ufw delete allow "$PRIMA_WEBRTC/udp" > /dev/null || true; fi
    if [ -n "$PRIMA_SRT" ] && [ "$PRIMA_SRT" != "$SRT" ]; then ufw delete allow "$PRIMA_SRT/udp" > /dev/null || true; fi
    ufw allow "$RTMP/tcp" comment "ORION $NOME drone RTMP" > /dev/null
    ufw allow "$WEBRTC/udp" comment "ORION $NOME drone WebRTC" > /dev/null
    ufw allow "$SRT/udp" comment "ORION $NOME drone SRT" > /dev/null
fi

docker compose -f "$DIR/compose.yaml" up -d --quiet-pull > /dev/null
echo "Drone pronto per $NOME: il pilota trasmette su rtmp://$DOMINIO$([ "$RTMP" = 1935 ] || echo ":$RTMP")/drone/<chiave>, o in SRT su srt://$DOMINIO:$SRT?streamid=publish:drone/<chiave>."
echo "Resta da accenderlo in ORION: Impostazioni › Funzioni sperimentali › Drone. Le chiavi si danno dal centro operativo, con un'emergenza aperta."
echo "Porte del drone: $RTMP/TCP (RTMP), $WEBRTC/UDP (WebRTC) e $SRT/UDP (SRT), aperte nel firewall; se il server sta dietro un router inoltratele al server, se è in cloud apritele anche nelle regole di rete del fornitore (su AWS il Security Group)."
[ -z "$PRIMA_RTMP" ] || [ "$PRIMA_RTMP/$PRIMA_WEBRTC/$PRIMA_SRT" = "$RTMP/$WEBRTC/$SRT" ] || echo "Prima erano $PRIMA_RTMP/TCP, $PRIMA_WEBRTC/UDP${PRIMA_SRT:+ e $PRIMA_SRT/UDP}: chiudete quelle cambiate sul router e ridate al pilota l'indirizzo nuovo."
