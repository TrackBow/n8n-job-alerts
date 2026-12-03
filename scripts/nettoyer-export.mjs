// Nettoie les exports bruts de n8n avant publication sur GitHub.
//
//   node scripts/nettoyer-export.mjs             workflows/raw/*.json  ->  workflows/<nom>.json
//   node scripts/nettoyer-export.mjs --verifier  vérifie que workflows/*.json est publiable (utilisé par la CI)
//
// Ce qu'on retire ou remplace :
//   - pinData : données épinglées (contenu de vrais mails)
//   - credentials.<type>.id : identifiants internes des credentials (on garde le nom)
//   - id, versionId, meta.instanceId, webhookId, settings.errorWorkflow : identifiants propres à MON instance
//   - adresse Gmail, ID de la Google Sheet, ID du libellé Gmail : données personnelles -> valeurs à remplacer
// Les secrets eux-mêmes (jetons OAuth) ne sont jamais dans l'export : ils restent chiffrés dans le volume Docker.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, basename } from 'node:path';

const DOSSIER_BRUT = 'workflows/raw';
const DOSSIER_PROPRE = 'workflows';

const REMPLACEMENTS = [
  // Seulement les adresses gmail.com : les expéditeurs des alertes (linkedin.com, indeed.com...) doivent rester.
  [/[\w.+-]+@gmail\.com/g, 'ton.adresse@gmail.com'],
  [/spreadsheets\/d\/[\w-]{20,}/g, 'spreadsheets/d/ID_DE_TA_GOOGLE_SHEET'],
  [/Label_\d+/g, 'ID_DU_LIBELLE_n8n-traite'],
];

// Parcourt tout l'objet et applique les remplacements à chaque chaîne de caractères.
function remplacerPartout(valeur, idsFeuilles) {
  if (typeof valeur === 'string') {
    let s = valeur;
    for (const id of idsFeuilles) s = s.split(id).join('ID_DE_TA_GOOGLE_SHEET');
    for (const [motif, remplacement] of REMPLACEMENTS) s = s.replace(motif, remplacement);
    return s;
  }
  if (Array.isArray(valeur)) return valeur.map((v) => remplacerPartout(v, idsFeuilles));
  if (valeur && typeof valeur === 'object') {
    return Object.fromEntries(Object.entries(valeur).map(([k, v]) => [k, remplacerPartout(v, idsFeuilles)]));
  }
  return valeur;
}

function nettoyer(wf) {
  const propre = structuredClone(wf);
  for (const cle of ['id', 'versionId', 'meta', 'pinData']) delete propre[cle];
  propre.active = false; // un workflow importé doit être relu et configuré avant d'être activé
  if (propre.settings) delete propre.settings.errorWorkflow;

  // L'ID de la feuille apparaît en clair dans documentId.value : on le relève pour le remplacer partout.
  const idsFeuilles = new Set();
  for (const noeud of propre.nodes) {
    delete noeud.webhookId;
    for (const cred of Object.values(noeud.credentials ?? {})) delete cred.id;
    const id = noeud.parameters?.documentId?.value;
    if (typeof id === 'string' && id.length >= 20) idsFeuilles.add(id);
  }
  return remplacerPartout(propre, idsFeuilles);
}

// Liste des problèmes qui empêchent de publier un fichier.
function problemes(wf) {
  const texte = JSON.stringify(wf);
  const liste = [];
  if (wf.pinData && Object.keys(wf.pinData).length > 0) liste.push('pinData non vide');
  if (wf.meta?.instanceId) liste.push('meta.instanceId présent');
  if (wf.nodes.some((n) => Object.values(n.credentials ?? {}).some((c) => c.id))) liste.push('ID de credentials présent');
  if (/[\w.+-]+@gmail\.com/.test(texte.replaceAll('ton.adresse@gmail.com', ''))) liste.push('adresse Gmail personnelle');
  if (/Label_\d+/.test(texte)) liste.push('ID de libellé Gmail');
  if (/spreadsheets\/d\/(?!ID_DE_TA_GOOGLE_SHEET)[\w-]{20,}/.test(texte)) liste.push('ID de Google Sheet');
  return liste;
}

const nomFichier = (nom) =>
  nom.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.json';

if (process.argv.includes('--verifier')) {
  const fichiers = readdirSync(DOSSIER_PROPRE).filter((f) => f.endsWith('.json'));
  let ok = true;
  for (const f of fichiers) {
    const p = problemes(JSON.parse(readFileSync(join(DOSSIER_PROPRE, f), 'utf8')));
    console.log(p.length ? `ÉCHEC  ${f} : ${p.join(', ')}` : `OK     ${f}`);
    if (p.length) ok = false;
  }
  if (fichiers.length === 0) { console.log('Aucun workflow à vérifier'); ok = false; }
  process.exit(ok ? 0 : 1);
} else {
  for (const f of readdirSync(DOSSIER_BRUT).filter((f) => f.endsWith('.json'))) {
    const brut = JSON.parse(readFileSync(join(DOSSIER_BRUT, f), 'utf8'));
    const propre = nettoyer(brut);
    const p = problemes(propre);
    if (p.length) { console.error(`ÉCHEC  ${f} : ${p.join(', ')}`); process.exit(1); }
    const sortie = join(DOSSIER_PROPRE, nomFichier(propre.name ?? basename(f, '.json')));
    writeFileSync(sortie, JSON.stringify(propre, null, 2) + '\n');
    console.log(`${f}  ->  ${sortie}`);
  }
}
