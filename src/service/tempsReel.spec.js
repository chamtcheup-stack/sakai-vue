import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { creerDecodeurStomp, encoderTrame, ouvrirTempsReel } from './tempsReel';

// Mêmes essais que src/test/js/temps-reel.test.mjs du serveur. Le WebSocket est simulé, et le temps aussi : les attentes
// de 30 secondes ne prennent rien.
const URL_WS = 'http://sce.test/api/temps-reel';

class FauxWebSocket {
    static ouverts = [];
    constructor(adresse, protocoles) {
        Object.assign(this, { adresse, protocoles, envois: [], fermee: null });
        FauxWebSocket.ouverts.push(this);
    }
    send(texte) {
        this.envois.push(texte);
    }
    close(code) {
        this.fermee = code ?? 1005;
    }
    // Ce que fait le serveur
    ouvrir() {
        this.onopen?.({});
    }
    recevoir(texte) {
        this.onmessage?.({ data: texte });
    }
    accueillir(battement = '10000,10000') {
        this.ouvrir();
        this.recevoir(`CONNECTED\nversion:1.2\nheart-beat:${battement}\n\n\0`);
    }
    message(sujet, objet) {
        this.recevoir(encoderTrame('MESSAGE', { destination: sujet, subscription: '0' }, JSON.stringify(objet)));
    }
    refuser(statut, message) {
        this.recevoir(encoderTrame('ERROR', { message, statut: String(statut) }));
        this.couper(1002);
    }
    couper(code = 1006, reason = '') {
        this.onclose?.({ code, reason });
    }
}

let direct;
let journal;

function ouvrir(sujets = {}, options = {}) {
    direct = ouvrirTempsReel(URL_WS, options.jeton ?? (() => 'jeton-1'), sujets, {
        WebSocket: FauxWebSocket,
        surOuverture: () => journal.push('ouvert'),
        surFermeture: (fin) => journal.push(fin),
        surErreur: (erreur) => journal.push(erreur.message),
        ...options
    });
    return derniere();
}

const derniere = () => FauxWebSocket.ouverts.at(-1);
const trames = (ws) => {
    const recues = [];
    const decodeur = creerDecodeurStomp((t) => recues.push(t));
    ws.envois.forEach((e) => decodeur.ajouter(e));
    return recues;
};

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
    vi.spyOn(Math, 'random').mockReturnValue(0.5); // 0,5 : délais sans écart
    FauxWebSocket.ouverts = [];
    journal = [];
});

afterEach(() => {
    direct?.fermer();
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('trames STOMP', () => {
    it('une trame encodée est relue à l’identique, accents, deux-points et retours compris', () => {
        const recues = [];
        const decodeur = creerDecodeurStomp((t) => recues.push(t));
        const corps = '{"motif":"Sécurité : 2 500 € 🙂"}';
        const entetes = { destination: '/topic/x', motif: 'a:b\\c\nd\re', 'content-length': String(new TextEncoder().encode(corps).length) };
        const texte = encoderTrame('MESSAGE', entetes, corps);
        for (const morceau of texte) {
            decodeur.ajouter(morceau); // caractère par caractère
        }
        decodeur.ajouter('\n\r\n'); // battements de cœur
        decodeur.ajouter(`${texte}\n${texte}`); // deux trames d'un coup
        expect(recues).toHaveLength(3);
        recues.forEach((trame) => expect(trame).toEqual({ commande: 'MESSAGE', entetes, corps }));
    });

    it('un en-tête répété : le premier compte ; un nom d’en-tête piégé reste un simple texte', () => {
        const recues = [];
        creerDecodeurStomp((t) => recues.push(t)).ajouter('MESSAGE\r\na:1\r\na:2\r\n__proto__:x\r\n\r\ncorps\0');
        expect(recues[0].entetes.a).toBe('1');
        expect({}.x).toBeUndefined();
    });
});

describe('ouverture', () => {
    it('onOpen présente le jeton dans la trame CONNECT, puis les abonnements partent', () => {
        const ws = ouvrir({ '/topic/a': () => {}, '/topic/b': () => {} });
        expect(ws.adresse).toBe('ws://sce.test/api/temps-reel');
        expect(ws.protocoles).toEqual(['v12.stomp']);
        expect(ws.adresse).not.toContain('jeton-1');
        ws.ouvrir();
        const [connect] = trames(ws);
        expect(connect.commande).toBe('CONNECT');
        expect(connect.entetes.Authorization).toBe('Bearer jeton-1');
        expect(connect.entetes['heart-beat']).toBe('0,10000');
        expect(direct.estConnecte()).toBe(false);
        ws.recevoir('CONNECTED\nversion:1.2\nheart-beat:10000,10000\n\n\0');
        expect(
            trames(ws)
                .slice(1)
                .map((t) => [t.commande, t.entetes.destination])
        ).toEqual([
            ['SUBSCRIBE', '/topic/a'],
            ['SUBSCRIBE', '/topic/b']
        ]);
        expect(direct.estConnecte()).toBe(true);
        expect(journal).toEqual(['ouvert']);
    });

    it('une page en https ouvre une connexion chiffrée', () => {
        direct = ouvrirTempsReel('https://sce.test/api/temps-reel', 'x', {}, { WebSocket: FauxWebSocket });
        expect(derniere().adresse).toBe('wss://sce.test/api/temps-reel');
    });

    it('chaque message va au gestionnaire de son sujet ; une erreur d’affichage ne coupe rien', () => {
        const recus = [];
        const ws = ouvrir({
            '/topic/a': (m) => recus.push(['a', m]),
            '/topic/b': () => {
                throw new Error('affichage');
            }
        });
        ws.accueillir();
        ws.message('/topic/b', { n: 1 });
        ws.message('/topic/a', { n: 2 });
        ws.message('/topic/inconnu', { n: 3 });
        ws.recevoir(encoderTrame('MESSAGE', { destination: '/topic/a' }, 'pas du json'));
        expect(recus).toEqual([['a', { n: 2 }]]);
        expect(journal[1]).toBe('affichage');
        expect(direct.estConnecte()).toBe(true);
    });
});

describe('coupures', () => {
    it('onClose planifie un nouvel essai, de plus en plus tard, sans jamais dépasser 30 s', () => {
        ouvrir();
        const delais = [];
        for (let i = 0; i < 8; i++) {
            derniere().couper();
            delais.push(journal.at(-1).prochainEssai);
            expect(journal.at(-1).essais).toBe(i + 1);
            const avant = FauxWebSocket.ouverts.length;
            vi.advanceTimersByTime(delais.at(-1) - 1);
            expect(FauxWebSocket.ouverts.length, 'pas avant la fin du délai').toBe(avant);
            vi.advanceTimersByTime(1);
            expect(FauxWebSocket.ouverts.length).toBe(avant + 1);
        }
        expect(delais).toEqual([1000, 2000, 4000, 8000, 16000, 30000, 30000, 30000]);
    });

    it('après une reconnexion, la page est prévenue pour recharger, et réabonnée', () => {
        const ws = ouvrir({ '/topic/a': () => {} });
        ws.accueillir();
        ws.couper();
        vi.advanceTimersByTime(1000);
        derniere().accueillir();
        expect(journal.filter((j) => j === 'ouvert')).toHaveLength(2);
        expect(trames(derniere()).at(-1).entetes.destination).toBe('/topic/a');
    });

    it('le délai repart du minimum après 10 s de connexion saine, pas avant', () => {
        ouvrir();
        for (let i = 0; i < 4; i++) {
            derniere().couper();
            vi.advanceTimersByTime(journal.at(-1).prochainEssai); // juste le nouvel essai, sans attendre sa réponse
        }
        derniere().accueillir();
        derniere().couper();
        expect(journal.at(-1).prochainEssai).toBe(16000);
        vi.advanceTimersByTime(16000);
        derniere().accueillir('0,0');
        vi.advanceTimersByTime(10000);
        derniere().couper();
        expect(journal.at(-1).prochainEssai).toBe(1000);
    });

    it('trois battements manqués : connexion abandonnée, même si le navigateur n’a rien signalé', () => {
        const ws = ouvrir();
        ws.accueillir();
        for (let i = 0; i < 12; i++) {
            vi.advanceTimersByTime(10000);
            ws.recevoir('\n');
        }
        expect(direct.estConnecte()).toBe(true);
        vi.advanceTimersByTime(40000);
        expect(direct.estConnecte()).toBe(false);
        expect(journal.at(-1).raison).toBe('plus aucun signe du serveur');
        expect(ws.fermee).not.toBeNull();
        ws.couper(); // le navigateur s'en aperçoit plus tard : ignoré
        vi.advanceTimersByTime(1000);
        expect(FauxWebSocket.ouverts).toHaveLength(2);
    });

    it('pas de réponse à l’ouverture : abandon après 10 s, puis nouvel essai', () => {
        ouvrir().ouvrir();
        vi.advanceTimersByTime(10000);
        expect(journal.at(-1).raison).toBe('pas de réponse du serveur');
        vi.advanceTimersByTime(1000);
        expect(FauxWebSocket.ouverts).toHaveLength(2);
    });

    it.each([401, 403])('refus %i du serveur : arrêt, avec son message', (statut) => {
        ouvrir().ouvrir();
        derniere().refuser(statut, 'Non authentifié : jeton expiré');
        expect(journal.at(-1)).toMatchObject({ statut, raison: 'Non authentifié : jeton expiré', prochainEssai: null });
        vi.advanceTimersByTime(120000);
        expect(FauxWebSocket.ouverts).toHaveLength(1);
    });

    it('une autre erreur du serveur n’arrête pas les essais', () => {
        ouvrir().accueillir();
        derniere().refuser(400, 'Trame refusée');
        expect(journal.at(-1).prochainEssai).toBe(1000);
    });

    it('jeton renouvelé entre-temps : la reconnexion utilise celui du moment', () => {
        let jeton = 'ancien';
        ouvrir({}, { jeton: () => jeton }).accueillir();
        jeton = 'renouvelé';
        derniere().couper(4401, 'jeton expiré ou compte modifié');
        vi.advanceTimersByTime(1000);
        derniere().ouvrir();
        expect(trames(derniere())[0].entetes.Authorization).toBe('Bearer renouvelé');
    });

    it('le réseau revient : essai immédiat, un seul, et l’essai planifié est annulé', () => {
        ouvrir();
        for (let i = 0; i < 6; i++) {
            derniere().couper();
            vi.advanceTimersByTime(journal.at(-1).prochainEssai);
        }
        derniere().couper();
        const avant = FauxWebSocket.ouverts.length;
        window.dispatchEvent(new Event('online'));
        direct.reessayer();
        expect(FauxWebSocket.ouverts.length).toBe(avant + 1);
        derniere().accueillir('0,0');
        vi.advanceTimersByTime(120000);
        expect(FauxWebSocket.ouverts.length).toBe(avant + 1);
        expect(direct.estConnecte()).toBe(true);
    });

    it('fermer() arrête tout : plus d’essai, plus de message', () => {
        const ws = ouvrir({ '/topic/a': () => journal.push('message') });
        ws.accueillir();
        direct.fermer();
        expect(ws.fermee).toBe(1000);
        ws.message('/topic/a', {});
        ws.couper(1000);
        vi.advanceTimersByTime(120000);
        direct.reessayer();
        window.dispatchEvent(new Event('online'));
        expect(journal).toEqual(['ouvert']);
        expect(FauxWebSocket.ouverts).toHaveLength(1);
    });

    it('fermer() pendant l’attente annule l’essai planifié', () => {
        ouvrir().couper();
        direct.fermer();
        vi.advanceTimersByTime(120000);
        expect(FauxWebSocket.ouverts).toHaveLength(1);
    });

    it('une adresse interdite par le navigateur est signalée, sans boucle', () => {
        direct = ouvrirTempsReel(
            URL_WS,
            'x',
            {},
            {
                WebSocket: class {
                    constructor() {
                        throw new Error('interdit');
                    }
                },
                surFermeture: (fin) => journal.push(fin)
            }
        );
        expect(journal).toHaveLength(1);
        expect(journal[0].prochainEssai).toBeNull();
    });
});
