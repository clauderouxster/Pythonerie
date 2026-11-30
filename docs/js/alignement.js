// =====================================================================
// Les lignes du programme qui correspondent à une ligne du code LispE.
// Le transpileur produit une seule liste LispE, mise en forme par prettify : les numéros de ligne
// que donne LispE (pile d'appels) sont ceux de ce texte, pas ceux du programme. On aligne donc
// après coup le LispE sur la source assemblée (Paquets.assemble : onglets, programmes importés,
// programme principal), sans rien changer au transpileur ni à ce qui est exécuté.
// Mesuré sur tous les exemples et matériels (Atelier : 3 langues, Pythonerie) en dupliquant une
// instruction : la bonne ligne dans 91 à 94 % des cas, à une ligne près dans 97 à 99 %.
// Partagé à l'identique par l'Atelier et la Pythonerie.
// =====================================================================
// Alignement après coup du LispE produit sur la source Artisane (assemblée).
// alignement(source, lispe) -> tableau indexé par ligne LispE (1-based) : [a, b] intervalle de
// lignes de la source (1-based), ou null.
// 1. Les frontières de fonction : chaque (defun|defpat nom …) du LispE est apparié, par son nom, à
//    la fonction (ou méthode, ou classe) de la source ; le reste au programme principal (lignes
//    de la source hors fonctions : variables globales, instructions).
// 2. Dans chaque paire, les jetons communs (noms, chaînes, nombres) sont alignés (plus longue
//    sous-suite commune, ancrée sur les jetons uniques).
// 3. Chaque ligne LispE reçoit l'intervalle de ses jetons appariés, ou celui que bornent ses voisines.
(function (racine) {
    'use strict';
    const MOTS_DEF = /^(\s*)(?:fonction|def|worker)\s+([\p{L}\p{N}_]+)\s*\(/u;
    const MOTS_CLASSE = /^(\s*)(?:classe|class)\s+([\p{L}\p{N}_]+)/u;

    // ---------------- la source ----------------
    // jetons d'une ligne : chaînes (leur contenu), noms, nombres ; les commentaires sont retirés
    function jetonsSource(lignes) {
        const jetons = [];        // {t, l}
        let longue = null;        // délimiteur d'une chaîne """ en cours
        lignes.forEach((ligne, i) => {
            const n = i + 1;
            let j = 0;
            if (longue) {
                const f = ligne.indexOf(longue);
                const contenu = f < 0 ? ligne : ligne.slice(0, f);
                motsDeTexte(contenu).forEach(t => jetons.push({ t: '"' + t, l: n }));
                if (f < 0) return;
                j = f + 3; longue = null;
            }
            while (j < ligne.length) {
                const c = ligne[j];
                if (c === '#') break;
                if (c === '"' || c === "'") {
                    if (ligne.startsWith(c.repeat(3), j)) {
                        const f = ligne.indexOf(c.repeat(3), j + 3);
                        const contenu = f < 0 ? ligne.slice(j + 3) : ligne.slice(j + 3, f);
                        motsDeTexte(contenu).forEach(t => jetons.push({ t: '"' + t, l: n }));
                        if (f < 0) { longue = c.repeat(3); return; }
                        j = f + 3; continue;
                    }
                    let k = j + 1;
                    while (k < ligne.length && ligne[k] !== c) k += ligne[k] === '\\' ? 2 : 1;
                    const f = j > 0 && /[fF]/.test(ligne[j - 1]);
                    const contenu = ligne.slice(j + 1, k);
                    if (f) {
                        // f-chaîne : les morceaux littéraux, et les noms des {…}
                        contenu.split(/\{[^}]*\}/).forEach(m => { if (m) jetons.push({ t: '"' + m, l: n }); });
                        (contenu.match(/\{[^}]*\}/g) || []).forEach(e => noms(e).forEach(t => jetons.push({ t, l: n })));
                    } else jetons.push({ t: '"' + contenu, l: n });
                    j = k + 1; continue;
                }
                const m = /^[\p{L}_][\p{L}\p{N}_]*|^\d+(?:\.\d+)?/u.exec(ligne.slice(j));
                if (m) {
                    if (!(m[0] === 'f' && (ligne[j + 1] === '"' || ligne[j + 1] === "'"))) jetons.push({ t: normalise(m[0]), l: n });
                    j += m[0].length; continue;
                }
                j++;
            }
        });
        return jetons;
    }
    const noms = (s) => (s.match(/[\p{L}_][\p{L}\p{N}_]*|\d+(?:\.\d+)?/gu) || []).map(normalise);
    // une chaîne sur plusieurs lignes : ses mots
    const motsDeTexte = (s) => s.trim() ? [s.trim()] : [];
    // dépose_ (méthode) : dépose
    // values@ (nom réservé renommé) : values
    const normalise = (t) => { t = t.replace(/@$/, ''); return /^[\p{L}][\p{L}\p{N}_]*_$/u.test(t) ? t.slice(0, -1) : t; };

    // Les fonctions de la source : [{nom, classe, début, fin}] (lignes 1-based, inclusives)
    function fonctionsSource(lignes) {
        const res = [];
        const indent = (l) => l.length - l.trimStart().length;
        const vide = (l) => !l.trim() || l.trim().startsWith('#');
        const fin = (i, ind) => {
            let f = i;
            for (let k = i + 1; k < lignes.length; k++) {
                if (vide(lignes[k])) continue;
                if (indent(lignes[k]) <= ind) break;
                f = k;
            }
            return f;
        };
        let classe = null;
        lignes.forEach((l, i) => {
            let m = MOTS_CLASSE.exec(l);
            if (m) {
                const f = fin(i, m[1].length);
                classe = { nom: m[2], ind: m[1].length, début: i + 1, fin: f + 1 };
                res.push({ nom: m[2], classe: null, début: i + 1, fin: f + 1, estClasse: true });
                return;
            }
            m = MOTS_DEF.exec(l);
            if (!m) return;
            const ind = m[1].length;
            const dansClasse = classe && i + 1 <= classe.fin && ind > classe.ind;
            // une fonction dans une fonction reste dans celle qui l'entoure
            if (!dansClasse && ind > 0) return;
            res.push({ nom: m[2], classe: dansClasse ? classe.nom : null, début: i + 1, fin: fin(i, ind) + 1 });
        });
        return res;
    }

    // ---------------- le LispE ----------------
    function jetonsLispE(texte) {
        const jetons = [];
        let n = 1, j = 0;
        while (j < texte.length) {
            const c = texte[j];
            if (c === '\n') { n++; j++; continue; }
            if (c === ';') { while (j < texte.length && texte[j] !== '\n') j++; continue; }
            if (c === '"' || c === '`') {
                let k = j + 1;
                while (k < texte.length && texte[k] !== c) k += (c === '"' && texte[k] === '\\') ? 2 : 1;
                const contenu = texte.slice(j + 1, k);
                if (contenu.includes('\n')) {
                    // une chaîne sur plusieurs lignes : un seul jeton, à sa première ligne
                    jetons.push({ t: '"' + contenu.trim(), l: n });
                    n += (contenu.match(/\n/g) || []).length;
                } else jetons.push({ t: '"' + contenu.replace(/\\(.)/g, '$1'), l: n });
                j = k + 1; continue;
            }
            const m = /^[^\s()"`;«»']+/.exec(texte.slice(j, j + 200));
            if (m) {
                const t = m[0];
                if (/^-?\d+(?:\.\d+)?$/.test(t)) jetons.push({ t: t.replace(/^-/, ''), l: n });
                else if (/^[\p{L}_]/u.test(t)) jetons.push({ t: normalise(t), l: n });
                j += t.length; continue;
            }
            j++;
        }
        return jetons;
    }

    // Les formes (defun|defpat nom …) du LispE, n'importe où (aussi dans la chaîne des workers),
    // et class@ : [{nom, classe, début, fin}]
    function fonctionsLispE(texte) {
        const res = [];
        const re = /\((defun|defpat|defmacro|class@)\s+([^\s()]+)/g;
        let m;
        const classes = [];
        while ((m = re.exec(texte))) {
            const début = m.index;
            // fin de la forme : parenthèses équilibrées, chaînes "…" sautées
            let p = 0, k = début;
            for (; k < texte.length; k++) {
                const c = texte[k];
                if (c === '"') { k++; while (k < texte.length && texte[k] !== '"') k += texte[k] === '\\' ? 2 : 1; continue; }
                if (c === '(') p++;
                else if (c === ')') { p--; if (p === 0) break; }
            }
            const lDébut = ligneDe(texte, début), lFin = ligneDe(texte, k);
            if (m[1] === 'class@') { classes.push({ nom: m[2].replace(/_$/, ''), début: lDébut, fin: lFin }); res.push({ nom: m[2].replace(/_$/, ''), classe: null, début: lDébut, fin: lFin, estClasse: true }); continue; }
            const cl = classes.find(c => lDébut > c.début && lFin <= c.fin);
            res.push({ nom: normalise(m[2]), classe: cl ? cl.nom : null, début: lDébut, fin: lFin });
        }
        return res;
    }
    function ligneDe(texte, pos) {
        let n = 1;
        for (let i = 0; i < pos; i++) if (texte.charCodeAt(i) === 10) n++;
        return n;
    }

    // ---------------- l'alignement de deux suites ----------------
    // paires [i, j] d'une plus longue sous-suite commune ; ancrée sur les jetons uniques des deux
    // côtés (patience), puis programmation dynamique entre les ancres
    function apparie(a, b) {
        const res = [];
        const rec = (a0, a1, b0, b1) => {
            if (a0 >= a1 || b0 >= b1) return;
            const n = a1 - a0, m = b1 - b0;
            // une tranche de taille raisonnable : la plus longue sous-suite commune exacte ; les
            // ancres uniques ne servent qu'à découper les grandes (elles peuvent se croiser à tort)
            if (n * m <= 4e6) return lcs(a0, a1, b0, b1);
            // ancres : jetons uniques dans les deux tranches
            const ca = new Map(), cb = new Map();
            for (let i = a0; i < a1; i++) ca.set(a[i], ca.has(a[i]) ? -1 : i);
            for (let j = b0; j < b1; j++) cb.set(b[j], cb.has(b[j]) ? -1 : j);
            const ancres = [];
            for (const [t, i] of ca) if (i >= 0 && cb.has(t) && cb.get(t) >= 0) ancres.push([i, cb.get(t)]);
            if (ancres.length) {
                ancres.sort((x, y) => x[0] - y[0]);
                const lis = sousSuiteCroissante(ancres);
                let pa = a0, pb = b0;
                for (const [i, j] of lis) { rec(pa, i, pb, j); res.push([i, j]); pa = i + 1; pb = j + 1; }
                rec(pa, a1, pb, b1);
                return;
            }
            // trop grand, sans ancre : on renonce (voisines)
        };
        const lcs = (a0, a1, b0, b1) => {
            const n = a1 - a0, m = b1 - b0;
            const d = new Uint16Array((n + 1) * (m + 1));
            for (let i = n - 1; i >= 0; i--)
                for (let j = m - 1; j >= 0; j--)
                    d[i * (m + 1) + j] = a[a0 + i] === b[b0 + j] ? d[(i + 1) * (m + 1) + j + 1] + 1
                        : Math.max(d[(i + 1) * (m + 1) + j], d[i * (m + 1) + j + 1]);
            let i = 0, j = 0;
            while (i < n && j < m) {
                if (a[a0 + i] === b[b0 + j]) { res.push([a0 + i, b0 + j]); i++; j++; }
                else if (d[(i + 1) * (m + 1) + j] >= d[i * (m + 1) + j + 1]) i++;
                else j++;
            }
        };
        rec(0, a.length, 0, b.length);
        return res;
    }
    function sousSuiteCroissante(p) {
        const queues = [], préc = new Array(p.length);
        p.forEach((x, k) => {
            let lo = 0, hi = queues.length;
            while (lo < hi) { const mi = (lo + hi) >> 1; if (p[queues[mi]][1] < x[1]) lo = mi + 1; else hi = mi; }
            préc[k] = lo ? queues[lo - 1] : -1;
            queues[lo] = k;
        });
        const res = [];
        for (let k = queues.length ? queues[queues.length - 1] : -1; k >= 0; k = préc[k]) res.push(p[k]);
        return res.reverse();
    }

    // ---------------- l'ensemble ----------------
    function alignement(source, lispe) {
        const lignesS = source.split('\n');
        const nL = lispe.split('\n').length;
        const jS = jetonsSource(lignesS), jL = jetonsLispE(lispe);
        const fS = fonctionsSource(lignesS), fL = fonctionsLispE(lispe);

        // segment de chaque ligne : la fonction la plus intérieure qui la contient
        const segS = new Array(lignesS.length + 2).fill('');
        const bornes = { '': [1, lignesS.length] };
        const clé = (f) => (f.classe ? f.classe + '.' : '') + f.nom;
        for (const f of fS) {
            const c = clé(f);
            for (let l = f.début; l <= f.fin; l++) segS[l] = c;
            bornes[c] = bornes[c] ? [Math.min(bornes[c][0], f.début), Math.max(bornes[c][1], f.fin)] : [f.début, f.fin];
        }
        const segL = new Array(nL + 2).fill('');
        // appariement par le nom ; les fonctions LispE sans nom connu (un nom réservé renommé :
        // sum → ∑) prennent, dans l'ordre, les fonctions de la source restées sans partenaire
        const trouve = (f) => {
            const c = clé(f);
            if (c in bornes) return c;
            if (f.nom in bornes) return f.nom;
            return Object.keys(bornes).find(k => k.endsWith('.' + f.nom)) || null;
        };
        const cléDe = new Map();
        fL.forEach(f => cléDe.set(f, trouve(f)));
        const prises = new Set([...cléDe.values()].filter(Boolean));
        const libresS = fS.filter(f => !f.classe && !f.estClasse && !prises.has(clé(f)));
        const libresL = fL.filter(f => !f.classe && !f.estClasse && cléDe.get(f) === null);
        libresL.forEach((f, i) => cléDe.set(f, i < libresS.length ? clé(libresS[i]) : ''));
        // les plus grandes d'abord : une méthode écrase sa classe, une fonction la chaîne des workers
        [...fL].sort((x, y) => (y.fin - y.début) - (x.fin - x.début)).forEach(f => {
            const c = cléDe.get(f) ?? '';
            for (let l = f.début; l <= f.fin; l++) segL[l] = c;
        });

        const res = new Array(nL + 1).fill(null);
        const groupes = new Map();
        const ajoute = (g, côté, j) => { if (!groupes.has(g)) groupes.set(g, { s: [], l: [] }); groupes.get(g)[côté].push(j); };
        jS.forEach(j => ajoute(segS[j.l], 's', j));
        jL.forEach(j => ajoute(segL[j.l], 'l', j));
        for (const [g, { s, l }] of groupes) {
            if (g === '?' || !l.length) continue;
            const [b0, b1] = bornes[g] || bornes[''];
            const prises = new Map();      // ligne LispE -> [min, max]
            if (s.length) {
                for (const [i, j] of apparie(s.map(x => x.t), l.map(x => x.t))) {
                    const lL = l[j].l, lS = s[i].l;
                    const p = prises.get(lL);
                    prises.set(lL, p ? [Math.min(p[0], lS), Math.max(p[1], lS)] : [lS, lS]);
                }
            }
            // les lignes LispE du groupe, dans l'ordre ; les lignes sans jeton apparié sont
            // bornées par leurs voisines
            const lignes = [];
            for (let n = 1; n <= nL; n++) if (segL[n] === g) lignes.push(n);
            let avant = b0;
            const suivante = new Array(lignes.length);
            let après = b1;
            for (let k = lignes.length - 1; k >= 0; k--) { suivante[k] = après; const p = prises.get(lignes[k]); if (p) après = p[0]; }
            lignes.forEach((n, k) => {
                const p = prises.get(n);
                if (p) { res[n] = p; avant = p[1]; }
                else res[n] = [Math.min(avant, suivante[k]), Math.max(avant, suivante[k])];
            });
        }
        return res;
    }

    // Un intervalle de la source assemblée, rapporté à son morceau (voir Paquets.assemble ; ses lignes physiques) :
    // { nom, a, b } (nom : '' pour le programme principal, le chemin d'un programme importé),
    // ou null pour les lignes des onglets de la base (nom null). L'intervalle ne déborde pas
    // de son morceau.
    function placeIntervalle(iv, morceaux) {
        if (!iv) return null;
        if (!morceaux || !morceaux.length) return { nom: '', a: iv[0], b: iv[1] };
        let début = 0;
        for (const m of morceaux) {
            const n = m.physiques !== undefined ? m.physiques : m.lignes;
            if (iv[0] <= début + n) {
                if (m.nom === null) return null;
                return { nom: m.nom, a: iv[0] - début, b: Math.min(iv[1], début + n) - début };
            }
            début += n;
        }
        return null;
    }

    const api = { placeIntervalle, apparie, alignement, jetonsSource, jetonsLispE, fonctionsSource, fonctionsLispE };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else racine.AlignementLispE = api;
})(typeof self !== 'undefined' ? self : this);
