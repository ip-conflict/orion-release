#!/bin/bash
# Un drone finto per provare la diretta senza volare: manda a MediaMTX quello che manda DJI Pilot 2 (RTMP,
# video H.264 senza B-frame, audio AAC), dall'immagine di prova di ffmpeg con l'orologio o da un video.
#   scripts/drone-finto.sh <indirizzo completo dal pannello Drone> [video] [minuti]
#   CODIFICA=h265 scripts/drone-finto.sh ...    come i DJI che mandano H.265 (anche CODIFICA=bframe)
#   scripts/drone-finto.sh 'srt://<dominio>:<porta>?streamid=publish:drone/<chiave>'    come un encoder in SRT
# Si ferma con Ctrl+C, come quando il pilota chiude la diretta. Serve ffmpeg (sudo apt install ffmpeg).

set -euo pipefail
errore() { echo "ERRORE: $*" >&2; exit 1; }

INDIRIZZO=${1:-}; VIDEO=${2:-}; MINUTI=${3:-}
if [[ $INDIRIZZO =~ ^srt://[^/?]+:[0-9]+\?streamid=publish:drone/[A-Za-z0-9_-]{24,64}$ ]]; then
    PROTOCOLLO=srt
    # MPEG-TS in pacchetti da 1316 byte: quello che si aspettano MediaMTX e gli encoder SRT.
    USCITA=(-f mpegts "$INDIRIZZO&pkt_size=1316")
elif [[ $INDIRIZZO =~ ^rtmp://[^/]+/drone/[A-Za-z0-9_-]{24,64}$ ]]; then
    PROTOCOLLO=rtmp
    USCITA=(-f flv "$INDIRIZZO")
else
    errore "Uso: $0 rtmp://<dominio>[:porta]/drone/<chiave> [video] [minuti], o l'indirizzo srt://… del pannello. È quello che dà il pannello Drone del centro operativo."
fi
command -v ffmpeg > /dev/null || errore "Serve ffmpeg: su Ubuntu sudo apt install ffmpeg, su Windows e Mac da ffmpeg.org."
[ "$PROTOCOLLO" != srt ] || ffmpeg -hide_banner -protocols 2> /dev/null | grep -qx '  *srt' \
    || errore "Questo ffmpeg non sa trasmettere in SRT (manca libsrt): usa l'indirizzo RTMP o un ffmpeg completo."
[ -z "$VIDEO" ] || [ -f "$VIDEO" ] || errore "Il video $VIDEO non c'è."
[[ -z $MINUTI || $MINUTI =~ ^[0-9]+$ ]] || errore "I minuti sono un numero."
CODIFICA=${CODIFICA:-h264}
[[ $CODIFICA =~ ^(h264|h265|bframe)$ ]] || errore "CODIFICA è h264 (di serie), h265 o bframe."

if [ -n "$VIDEO" ]; then
    # Il video ricomincia da capo finché la diretta non si ferma; il suo audio non serve, come quello del drone.
    IMMAGINE=(-re -stream_loop -1 -i "$VIDEO")
    SCALA=(-vf "scale=-2:720,fps=30")
else
    IMMAGINE=(-re -f lavfi -i "testsrc2=size=1280x720:rate=30")
    SCALA=()
fi
DURATA=(); [ -z "$MINUTI" ] || DURATA=(-t "$((MINUTI * 60))")
# Un fotogramma chiave ogni due secondi: chi apre la diretta in sala aspetta al massimo quello. Di serie niente
# B-frame, che il WebRTC del browser non mostra; 3 Mbit/s, meno del Matrice 4E (fino a 14), per provare anche da linee lente. H.265 e B-frame li converte il server.
case $CODIFICA in
    h264) VIDEO=(-c:v libx264 -preset veryfast -tune zerolatency -bf 0) ;;
    bframe) VIDEO=(-c:v libx264 -preset veryfast -bf 2) ;;
    h265) VIDEO=(-c:v libx265 -preset veryfast -x265-params log-level=error:bframes=3) ;;
esac

echo "Trasmetto in $CODIFICA ($PROTOCOLLO) verso ${INDIRIZZO%/*}/… (Ctrl+C per smettere)."
exec ffmpeg -hide_banner -loglevel warning -stats \
    "${IMMAGINE[@]}" \
    -re -f lavfi -i "anullsrc=channel_layout=stereo:sample_rate=48000" \
    -map 0:v:0 -map 1:a:0 "${SCALA[@]}" \
    "${VIDEO[@]}" -pix_fmt yuv420p \
    -b:v 3M -maxrate 3M -bufsize 6M -g 60 -keyint_min 60 -sc_threshold 0 \
    -c:a aac -b:a 64k \
    "${DURATA[@]}" "${USCITA[@]}"
