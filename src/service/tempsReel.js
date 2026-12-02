/**
 * Le direct du serveur, par WebSocket et STOMP 1.2 : même fonctionnement que js/temps-reel.js du serveur (console de
 * fraude), écrit ici en module pour le site.
 *
 *   connect()  ->  onOpen : trame CONNECT, avec le jeton  ->  CONNECTED : abonnements
 *   onMessage  :   les messages des sujets, donnés aux gestionnaires de la page
 *   onClose, silence trop long, pas de réponse à l'ouverture  ->  nouvel essai planifié (setTimeout, jamais d'attente)
 *
 * Le jeton part dans la première trame : un navigateur ne peut pas ajouter d'en-tête à l'ouverture d'un WebSocket, et
 * une adresse contenant le jeton resterait dans les journaux. « jeton » est une fonction : après un renouvellement, la
 * reconnexion utilise le nouveau.
 *
 * Coupures :
 *   - nouvel essai après 1 s, puis 2 s, 4 s... 30 s au plus, avec un peu de hasard ; tout de suite si le réseau revient
 *     (événement « online ») ou si l'onglet redevient visible ;
 *   - le serveur envoie un battement toutes les 10 secondes : trois manqués, et la connexion est abandonnée ;
 *   - le serveur ne garde pas les messages d'une page coupée : à chaque surOuverture, la page recharge ses données ;
 *   - refus du serveur (jeton absent ou expiré : 401, droit manquant : 403) : arrêt, il faut un autre jeton.
 *
 * S'abonner à un sujet sans en avoir le droit ferme la connexion : ne donner que les sujets permis (GET /api/moi).
 */
const DELAI_MIN = 1000;
const DELAI_MAX = 30000;
const DELAI_OUVERTURE = 10000;
const BATTEMENT = 10000;
const SILENCES_TOLERES = 3;
const STABLE = 10000; // une connexion qui a tenu ce temps était saine : le délai repart du minimum

// ------------------------------------------------------------------ trames STOMP

const ECHAPPEMENTS = { '\\': '\\\\', '\r': '\\r', '\n': '\\n', ':': '\\c' };
const RETOURS = { '\\\\': '\\', '\\r': '\r', '\\n': '\n', '\\c': ':' };

export function encoderTrame(commande, entetes = {}, corps = '') {
    const brut = commande === 'CONNECT' || commande === 'CONNECTED'; // norme : ces trames n'échappent rien
    const ecrire = (texte) => (brut ? String(texte) : String(texte).replace(/[\\\r\n:]/g, (c) => ECHAPPEMENTS[c]));
    const lignes = [commande, ...Object.keys(entetes).map((nom) => `${ecrire(nom)}:${ecrire(entetes[nom])}`)];
    return `${lignes.join('\n')}\n\n${corps}\0`;
}

const retablir = (texte, brut) => (brut ? texte : texte.replace(/\\[\\rnc]/g, (c) => RETOURS[c]));

// Position après « octets » octets UTF-8 à partir de « debut » ; -1 s'il en manque
function avancer(texte, debut, octets) {
    let i = debut;
    let reste = octets;
    while (reste > 0) {
        if (i >= texte.length) {
            return -1;
        }
        const code = texte.codePointAt(i);
        reste -= code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
        i += code < 0x10000 ? 1 : 2;
    }
    return reste === 0 ? i : -1;
}

/** Reçoit le texte morceau par morceau ; surTrame(trame) à chaque trame complète, rien pour un battement. */
export function creerDecodeurStomp(surTrame) {
    let tampon = '';

    function lire() {
        const separation = /\r?\n\r?\n/.exec(tampon);
        if (!separation) {
            return null;
        }
        const lignes = tampon.slice(0, separation.index).split(/\r?\n/);
        const trame = { commande: lignes[0], entetes: {}, corps: '' };
        const brut = trame.commande === 'CONNECTED';
        for (const ligne of lignes.slice(1)) {
            const p = ligne.indexOf(':');
            const nom = retablir(ligne.slice(0, p), brut);
            if (p > 0 && !Object.hasOwn(trame.entetes, nom)) {
                trame.entetes[nom] = retablir(ligne.slice(p + 1), brut); // répété : le premier compte
            }
        }
        const debut = separation.index + separation[0].length;
        let fin;
        if (trame.entetes['content-length'] !== undefined) {
            fin = avancer(tampon, debut, Number(trame.entetes['content-length'])); // en octets : les accents comptent double
            if (fin < 0 || fin >= tampon.length) {
                return null;
            }
        } else {
            fin = tampon.indexOf('\0', debut);
            if (fin < 0) {
                return null;
            }
        }
        trame.corps = tampon.slice(debut, fin);
        tampon = tampon.slice(fin + 1);
        return trame;
    }

    return {
        ajouter(texte) {
            tampon += texte;
            for (;;) {
                tampon = tampon.replace(/^[\r\n]+/, ''); // entre deux trames : battements de cœur
                const trame = tampon ? lire() : null;
                if (!trame) {
                    return;
                }
                surTrame(trame);
            }
        }
    };
}

// ------------------------------------------------------------------ connexion

/**
 * Ouvre la connexion et la garde ouverte jusqu'à fermer().
 * @param sujets { '/topic/...': (message) => {} } : un gestionnaire par sujet, JSON déjà converti
 * @param options surOuverture(), surFermeture({ code, raison, statut, essais, prochainEssai }), surErreur(erreur),
 *                WebSocket (pour les tests)
 */
export function ouvrirTempsReel(url, jeton, sujets, options = {}) {
    const Prise = options.WebSocket ?? window.WebSocket;
    let ws = null; // la connexion qui s'ouvre ou qui est ouverte ; null si coupée
    let decodeur = null;
    let arrete = false;
    let connecte = false;
    let refus = null; // statut donné par une trame ERROR
    let echecs = 0;
    let dernierRecu = 0;
    const minuteurs = { ouverture: null, essai: null, silence: null, stable: null };

    function adresse() {
        const complete = new URL(url, window.location.href);
        complete.protocol = complete.protocol === 'https:' || complete.protocol === 'wss:' ? 'wss:' : 'ws:';
        return complete.href;
    }

    function connect() {
        annuler('essai');
        if (arrete || ws) {
            return;
        }
        let prise;
        try {
            prise = new Prise(adresse(), ['v12.stomp']);
        } catch (erreur) {
            arrete = true; // adresse interdite par le navigateur : un nouvel essai ne changerait rien
            signaler('surFermeture', { code: 0, raison: String(erreur), statut: null, essais: echecs, prochainEssai: null });
            return;
        }
        ws = prise;
        refus = null;
        decodeur = creerDecodeurStomp((trame) => ws === prise && traiter(trame));
        prise.onopen = () => ws === prise && onOpen();
        prise.onmessage = (e) => ws === prise && onMessage(e.data);
        prise.onclose = (e) => ws === prise && onClose(e.code, e.reason);
        // onerror n'apporte rien de plus : le navigateur appelle toujours onclose ensuite
        minuteurs.ouverture = setTimeout(() => abandonner('pas de réponse du serveur'), DELAI_OUVERTURE);
    }

    function onOpen() {
        const valeur = typeof jeton === 'function' ? jeton() : jeton;
        // 0 : la page ne promet pas de battement, car un navigateur ralentit les minuteurs d'un onglet caché
        const entetes = { 'accept-version': '1.2', host: window.location.host, 'heart-beat': `0,${BATTEMENT}` };
        if (valeur) {
            entetes.Authorization = `Bearer ${valeur}`;
        }
        ws.send(encoderTrame('CONNECT', entetes));
    }

    function onMessage(texte) {
        dernierRecu = Date.now();
        decodeur.ajouter(texte);
    }

    function traiter(trame) {
        if (trame.commande === 'CONNECTED') {
            surConnexion(trame);
        } else if (trame.commande === 'MESSAGE') {
            distribuer(trame);
        } else if (trame.commande === 'ERROR') {
            refus = { statut: Number(trame.entetes.statut) || null, message: trame.entetes.message }; // onClose suit
        }
    }

    function surConnexion(trame) {
        annuler('ouverture');
        connecte = true;
        Object.keys(sujets).forEach((sujet, i) => ws.send(encoderTrame('SUBSCRIBE', { id: String(i), destination: sujet })));
        const promis = Number(String(trame.entetes['heart-beat'] ?? '0,0').split(',')[0]);
        if (promis > 0) {
            const intervalle = Math.max(promis, BATTEMENT);
            minuteurs.silence = setInterval(() => {
                if (Date.now() - dernierRecu > SILENCES_TOLERES * intervalle) {
                    abandonner('plus aucun signe du serveur');
                }
            }, intervalle);
        }
        minuteurs.stable = setTimeout(() => (echecs = 0), STABLE);
        signaler('surOuverture');
    }

    function distribuer(trame) {
        const gestionnaire = sujets[trame.entetes.destination];
        if (typeof gestionnaire !== 'function') {
            return;
        }
        try {
            gestionnaire(JSON.parse(trame.corps));
        } catch (erreur) {
            erreurGestionnaire(erreur); // une erreur d'affichage ne coupe pas le direct
        }
    }

    // La connexion est finie, quelle qu'en soit la façon : on ne bloque rien, le prochain essai est seulement planifié
    function onClose(code, raison) {
        ws = null;
        connecte = false;
        ['ouverture', 'silence', 'stable'].forEach(annuler);
        if (arrete) {
            return; // fermer() a été appelé
        }
        const fin = { code, raison: refus?.message || raison || '', statut: refus?.statut ?? null, essais: echecs + 1, prochainEssai: null };
        if (fin.statut === 401 || fin.statut === 403) {
            arrete = true; // il faut un autre jeton, ou un autre droit
        } else {
            fin.prochainEssai = delaiSuivant();
            echecs += 1;
            minuteurs.essai = setTimeout(connect, fin.prochainEssai);
        }
        signaler('surFermeture', fin);
    }

    function delaiSuivant() {
        const base = Math.min(DELAI_MAX, DELAI_MIN * 2 ** Math.min(echecs, 20));
        return Math.round(base * (0.8 + 0.4 * Math.random()));
    }

    // Connexion muette : le navigateur peut mettre longtemps à appeler onclose, on n'attend pas qu'il le fasse
    function abandonner(raison) {
        const muette = ws;
        if (!muette) {
            return;
        }
        muette.onopen = muette.onmessage = muette.onclose = null;
        onClose(4000, raison);
        try {
            muette.close();
        } catch {
            // déjà fermée
        }
    }

    // Le réseau revient, l'onglet redevient visible : inutile d'attendre la fin du délai
    function reessayer() {
        if (!arrete && !ws) {
            connect();
        }
    }

    function surVisible() {
        if (document.visibilityState === 'visible') {
            reessayer();
        }
    }

    function ecouter(oui) {
        const methode = oui ? 'addEventListener' : 'removeEventListener';
        window[methode]('online', reessayer);
        document[methode]('visibilitychange', surVisible);
    }

    function annuler(nom) {
        clearTimeout(minuteurs[nom]);
        clearInterval(minuteurs[nom]);
        minuteurs[nom] = null;
    }

    function signaler(nom, valeur) {
        if (typeof options[nom] !== 'function') {
            return;
        }
        try {
            options[nom](valeur);
        } catch (erreur) {
            erreurGestionnaire(erreur);
        }
    }

    function erreurGestionnaire(erreur) {
        if (typeof options.surErreur === 'function') {
            options.surErreur(erreur);
        } else {
            console.error(erreur);
        }
    }

    function fermer() {
        arrete = true;
        Object.keys(minuteurs).forEach(annuler);
        ecouter(false);
        if (ws) {
            const prise = ws;
            ws = null;
            prise.close(1000);
        }
        connecte = false;
    }

    ecouter(true);
    connect();
    return { fermer, reessayer, estConnecte: () => connecte };
}
