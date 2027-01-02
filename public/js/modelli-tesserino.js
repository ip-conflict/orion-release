// Modelli pronti del configuratore, nello stesso formato di badge_modello (misure in punti).
window.MODELLI_TESSERINO = ((modelli) => modelli.map(m => ({
    id: m.id, nome: m.nome,
    fronte: { colori: m.colori, posizioni: m.fronte },
    fronteRetro: { colori: m.colori, posizioni: m.fronteRetro, retro: m.retro }
})))([
    {
        id: 'classico', nome: 'Classico',
        colori: {},
        retro: ['qr', 'codice'],
        fronte: null,
        fronteRetro: null
    },
    {
        id: 'chiaro', nome: 'Chiaro',
        colori: { fascia_alta: '#0b1f3a', fascia_ente: '#0b1f3a', fascia_qualifica: '#ffcc00', nome: '#0b1f3a', distretto: '#475569', titolo: '#0b1f3a' },
        retro: ['qr', 'codice'],
        fronte: {
            fascia_alta: { x: 0, y: 0, w: 243, h: 6 },
            fascia_ente: { x: 0, y: 136, w: 243, h: 17 },
            fascia_qualifica: { x: 8, y: 84, w: 58, h: 42 },
            foto: { x: 8, y: 14, w: 58, h: 70 },
            qualifica: { x: 10, y: 85.5, w: 54, h: 12 },
            nome: { x: 74, y: 13, w: 161, h: 16 },
            distretto: { x: 74, y: 29, w: 161, h: 9 },
            titolo: { x: 74, y: 46, w: 106, h: 13 },
            loghi: { x: 74, y: 62, w: 106, h: 34 },
            qr: { x: 190, y: 48, w: 46, h: 46 },
            codice: { x: 72, y: 103, w: 167, h: 28 },
            bandiera_it: { x: 12, y: 103, w: 22, h: 16 },
            bandiera_ue: { x: 40, y: 103, w: 22, h: 16 },
            ente: { x: 8, y: 138.5, w: 227, h: 12 }
        },
        fronteRetro: {
            fascia_alta: { x: 0, y: 0, w: 243, h: 6 },
            fascia_ente: { x: 0, y: 134, w: 243, h: 19 },
            fascia_qualifica: { x: 88, y: 50, w: 147, h: 19 },
            foto: { x: 8, y: 16, w: 72, h: 108 },
            qualifica: { x: 118, y: 52, w: 87, h: 15 },
            nome: { x: 88, y: 15, w: 147, h: 19 },
            distretto: { x: 88, y: 35, w: 147, h: 10 },
            titolo: { x: 88, y: 110, w: 147, h: 14 },
            loghi: { x: 88, y: 74, w: 147, h: 33 },
            ente: { x: 8, y: 137, w: 227, h: 13 },
            qr: { x: 84.5, y: 12, w: 74, h: 74 },
            codice: { x: 8, y: 104, w: 227, h: 36 },
            bandiera_it: { x: 91, y: 52, w: 23, h: 15 },
            bandiera_ue: { x: 209, y: 52, w: 23, h: 15 }
        }
    },
    {
        id: 'laterale', nome: 'Fascia laterale',
        colori: { fascia_alta: '#0b1f3a', fascia_ente: '#0f505e', fascia_qualifica: '#ffcc00', nome: '#0b1f3a', distretto: '#475569', titolo: '#0b1f3a' },
        retro: ['qr', 'codice', 'titolo', 'loghi'],
        fronte: {
            fascia_alta: { x: 0, y: 0, w: 68, h: 153 },
            fascia_qualifica: { x: 0, y: 86, w: 68, h: 17 },
            fascia_ente: { x: 68, y: 0, w: 175, h: 18 },
            foto: { x: 7, y: 12, w: 54, h: 68 },
            qualifica: { x: 4, y: 88, w: 60, h: 13 },
            bandiera_it: { x: 7, y: 118, w: 24, h: 16 },
            bandiera_ue: { x: 37, y: 118, w: 24, h: 16 },
            ente: { x: 74, y: 3, w: 163, h: 12 },
            nome: { x: 76, y: 24, w: 161, h: 16 },
            distretto: { x: 76, y: 40, w: 161, h: 9 },
            titolo: { x: 76, y: 57, w: 104, h: 13 },
            loghi: { x: 76, y: 73, w: 104, h: 34 },
            qr: { x: 189, y: 59, w: 46, h: 46 },
            codice: { x: 72, y: 116, w: 167, h: 30 }
        },
        fronteRetro: {
            fascia_alta: { x: 0, y: 0, w: 92, h: 153 },
            fascia_qualifica: { x: 92, y: 119, w: 151, h: 34 },
            fascia_ente: { x: 92, y: 0, w: 151, h: 22 },
            foto: { x: 10, y: 14, w: 72, h: 90 },
            bandiera_it: { x: 10, y: 118, w: 33, h: 22 },
            bandiera_ue: { x: 49, y: 118, w: 33, h: 22 },
            ente: { x: 98, y: 5, w: 139, h: 12 },
            nome: { x: 102, y: 54, w: 133, h: 20 },
            distretto: { x: 102, y: 76, w: 133, h: 11 },
            qualifica: { x: 100, y: 126, w: 135, h: 20 }
        }
    },
    {
        id: 'visibile', nome: 'Alta visibilità',
        colori: { sfondo: '#ffd500', fascia_alta: '#ffffff', fascia_ente: '#0b1f3a', fascia_qualifica: '#0b1f3a', nome: '#0b1f3a', distretto: '#0b1f3a', titolo: '#0b1f3a', qualifica: '#ffd500' },
        retro: ['qr', 'codice'],
        fronte: {
            fascia_alta: { x: 0, y: 36, w: 243, h: 74 },
            fascia_qualifica: { x: 0, y: 110, w: 243, h: 26 },
            fascia_ente: { x: 0, y: 135, w: 243, h: 18 },
            nome: { x: 8, y: 5, w: 227, h: 17 },
            distretto: { x: 8, y: 23, w: 227, h: 10 },
            foto: { x: 8, y: 40, w: 52, h: 66 },
            titolo: { x: 66, y: 40, w: 116, h: 12 },
            loghi: { x: 66, y: 54, w: 116, h: 24 },
            qr: { x: 190, y: 36.5, w: 44, h: 44 },
            codice: { x: 67, y: 81.5, w: 168, h: 27 },
            qualifica: { x: 42, y: 113, w: 159, h: 19 },
            bandiera_it: { x: 8, y: 114, w: 26, h: 17 },
            bandiera_ue: { x: 209, y: 114, w: 26, h: 17 },
            ente: { x: 8, y: 138, w: 227, h: 11 }
        },
        fronteRetro: {
            fascia_alta: { x: 0, y: 36, w: 243, h: 70 },
            fascia_qualifica: { x: 0, y: 106, w: 243, h: 30 },
            fascia_ente: { x: 0, y: 135, w: 243, h: 18 },
            nome: { x: 80, y: 5, w: 155, h: 17 },
            distretto: { x: 80, y: 23, w: 155, h: 10 },
            foto: { x: 8, y: 8, w: 66, h: 92 },
            titolo: { x: 80, y: 41, w: 155, h: 16 },
            loghi: { x: 80, y: 60, w: 155, h: 41 },
            qualifica: { x: 42, y: 110, w: 159, h: 21 },
            bandiera_it: { x: 8, y: 111, w: 29, h: 19 },
            bandiera_ue: { x: 206, y: 111, w: 29, h: 19 },
            ente: { x: 8, y: 138, w: 227, h: 11 }
        }
    }
]);
