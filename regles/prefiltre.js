// Pré-filtre par règles v2 : écarte d'office ce qui est certain, laisse le reste au LLM
// Critères : Nord (59) + Hainaut belge (+ Courtrai), télétravail accepté,
// pas de stage / alternance / bénévolat, pas de technos de niche. La séniorité n'est pas filtrée.
// Même principe que les parseurs : une fonction pure + deux adaptateurs (n8n / tests).

// Met en minuscules et retire les accents : "Marcq-en-Barœul" -> "marcq-en-baroeul"
const norm = (s) => (s || '').toLowerCase().replace(/œ/g, 'oe')
  .normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

// ---------- Contrat ----------
const CONTRATS_EXCLUS = [
  { re: /\bstag(e|es|iaire|iaires)\b/, raison: 'stage' },
  { re: /\binternship\b|\bintern\b/, raison: 'stage (internship)' },
  { re: /\balternan(ce|t|te|ts|tes)\b/, raison: 'alternance' },
  { re: /\bapprenti(e|s|es)?\b|contrat d.apprentissage/, raison: 'apprentissage' },
  // "apprentissage" seul = alternance, SAUF "apprentissage machine/automatique/profond" (= machine learning)
  { re: /\bapprentissage\b(?!\s+(machine|automatique|profond|par renforcement))/, raison: 'apprentissage' },
  { re: /\bbenevol(e|at)\b/, raison: 'bénévolat' },
  { re: /\bjobs? (d.)?ete\b/, raison: "job d'été" },
];

// ---------- Technos de niche (décision du 01/12 : à écarter, le reste du langage est libre) ----------
const TECHNOS_NICHE = [
  { re: /\bsage\s*(x3|100|1000)\b/, raison: 'Sage' },
  { re: /\bsap\b|\babap\b/, raison: 'SAP' },
  { re: /\bas\s?\/?400\b|\bibm\s?i\b|\brpg\b/, raison: 'AS400 / IBM i' },
  { re: /\bcobol\b|\bmainframe\b|\bgrands? systemes?\b/, raison: 'COBOL / mainframe' },
  { re: /\bwindev\b|\bwebdev\b/, raison: 'WinDev' },
];

// ---------- Lieu ----------
// Villes acceptées quand le lieu n'a pas de numéro de département (fréquent sur LinkedIn)
const VILLES_ZONE = new Set([
  'lille', 'lille et peripherie', 'roubaix', 'tourcoing', "villeneuve-d'ascq", 'croix',
  'marcq-en-baroeul', 'mons-en-baroeul', 'lambersart', 'la madeleine', 'wasquehal', 'lomme',
  'loos', 'hem', 'lesquin', 'seclin', 'ennevelin', 'armentieres', 'wattrelos', 'ronchin',
  'faches-thumesnil', 'valenciennes', 'saint-saulve', 'anzin', 'marly', 'onnaing', 'famars',
  'aulnoy-lez-valenciennes', 'denain', 'douai', 'cambrai', 'maubeuge', 'dunkerque',
  // Belgique proche (Hainaut + Courtrai)
  'mons', 'tournai', 'mouscron', 'charleroi', 'la louviere', 'ath', 'courtrai', 'kortrijk',
  'hainaut', 'province de hainaut',
]);
// Villes ou régions clairement hors zone
const VILLES_HORS_ZONE = new Set([
  'paris', 'ville de paris', 'ile-de-france', 'lyon', 'nantes', 'toulouse', 'marseille',
  'bordeaux', 'rennes', 'strasbourg', 'montpellier', 'nice', 'grenoble', 'metz', 'nancy',
  'valbonne', 'sophia antipolis', 'rouen', 'amiens', 'reims', 'tours', 'orleans', 'brest',
  'bruxelles', 'brussels', 'anvers', 'gand', 'liege', 'namur', 'luxembourg',
  'velizy-villacoublay', 'levallois-perret', 'palaiseau', 'bruz', 'tigery', 'nanterre',
  // Pôles d'emploi d'Île-de-France souvent cités sans département sur LinkedIn
  'la defense', 'paris la defense', 'courbevoie', 'puteaux', 'boulogne-billancourt',
  'issy-les-moulineaux', 'saint-denis', 'neuilly-sur-seine', 'rueil-malmaison', 'montrouge',
  'massy', 'saclay', 'guyancourt', 'saint-ouen', 'saint-ouen-sur-seine', 'clichy', 'meudon',
  'suresnes', 'malakoff', 'vincennes', 'montreuil', 'ivry-sur-seine', 'cergy', 'versailles',
  'saint-quentin-en-yvelines', 'marne-la-vallee', 'noisy-le-grand', 'creteil', 'evry',
]);

function evaluerLieu(lieuBrut) {
  const lieu = norm(lieuBrut);
  if (!lieu) return { zone: 'inconnu', detail: 'lieu absent' };
  if (/teletravail|remote|a distance|full remote/.test(lieu)) return { zone: 'zone', detail: 'télétravail' };

  // 1. Numéro de département : "Lille - 59", "Roubaix (59)"
  const dep = (lieu.match(/\((\d{2,3})\)|\s-\s(\d{2,3})$/) || []).slice(1).find(Boolean);
  if (dep) return dep === '59'
    ? { zone: 'zone', detail: `département ${dep}` }
    : { zone: 'hors_zone', detail: `département ${dep}` };

  // 2. Pays étrangers hors Belgique
  if (/,\s*(qc|on)\b|canada|suisse|switzerland|usa|united states|royaume-uni|espagne|allemagne/.test(lieu))
    return { zone: 'hors_zone', detail: 'étranger' };

  // 3. Nom de ville : on compare la ville entière, pas un morceau
  //    ("mons" ne doit pas reconnaître "mons-en-baroeul" par erreur)
  const ville = lieu.split(/,|\(| - /)[0].trim();
  if (VILLES_ZONE.has(ville)) return { zone: 'zone', detail: ville };
  if (VILLES_HORS_ZONE.has(ville)) return { zone: 'hors_zone', detail: ville };

  // 4. Inconnu : le LLM tranchera (il connaît la géographie)
  return { zone: 'inconnu', detail: ville };
}

// ---------- Application ----------
// offres -> mêmes offres + { zone, filtre: 'ecarte' | 'a_juger', raisonFiltre }
function appliquerPrefiltre(offres) {
  return offres.map((o) => {
    const texteContrat = norm(`${o.intitule} ${o.contrat || ''}`);
    const intitule = norm(o.intitule);

    const contratExclu = CONTRATS_EXCLUS.find((c) => c.re.test(texteContrat));
    const niche = TECHNOS_NICHE.find((t) => t.re.test(intitule));
    const lieu = evaluerLieu(o.lieu);

    let filtre = 'a_juger';
    let raisonFiltre = '';
    if (contratExclu) {
      filtre = 'ecarte';
      raisonFiltre = `Contrat : ${contratExclu.raison}`;
    } else if (niche) {
      filtre = 'ecarte';
      raisonFiltre = `Techno de niche : ${niche.raison}`;
    } else if (lieu.zone === 'hors_zone') {
      filtre = 'ecarte';
      raisonFiltre = `Hors zone : ${lieu.detail}`;
    }

    return { ...o, zone: lieu.zone, filtre, raisonFiltre };
  });
}

// ---------- Adaptateurs ----------
if (typeof module !== 'undefined') module.exports = { appliquerPrefiltre, evaluerLieu, norm };
if (typeof $input !== 'undefined') {
  return appliquerPrefiltre($input.all().map((item) => item.json)).map((json) => ({ json }));
}
