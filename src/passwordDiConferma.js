import bcrypt from 'bcrypt';
import { pool } from './db.js';
import { chiaveIndirizzo } from './middleware/rateLimiters.js';
import { accessoRiuscito, erroreAccesso, iniziaAccesso, messaggioAttesa } from './tentativiAccesso.js';

// Chi ha in mano per un momento la sessione di un altro non deve poter provare password a raffica: gli errori
// si contano con quelli dell'accesso. Se la password non va bene risponde da sé e torna false.
export async function confermaPassword(req, res, password, { stato = 403, messaggio = 'Password non corretta.' } = {}) {
    const rete = chiaveIndirizzo(req.ip);
    const inPausa = (attesa) => {
        res.set('Retry-After', String(attesa));
        res.status(429).json({ message: messaggioAttesa(attesa), attesa });
        return false;
    };
    const tentativo = iniziaAccesso(req.user.username, rete);
    if (tentativo.attesa) return inPausa(tentativo.attesa);
    try {
        const salvata = (await pool.query('SELECT password FROM users WHERE id = $1', [req.user.id])).rows[0]?.password;
        if (typeof password === 'string' && password && salvata && await bcrypt.compare(password, salvata)) {
            accessoRiuscito(req.user.username, rete);
            return true;
        }
        const { attesa } = erroreAccesso(req.user.username, rete);
        if (attesa) return inPausa(attesa);
        res.status(stato).json({ message: messaggio });
        return false;
    } finally {
        tentativo.fine();
    }
}
