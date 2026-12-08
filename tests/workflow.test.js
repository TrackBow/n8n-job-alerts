// Garde-fou : le code des nœuds du workflow exporté doit être IDENTIQUE aux fichiers du dépôt.
// Évite de tester un code qui n'est pas celui qui tourne (cf. la règle Sage X3 perdue en session 5).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const racine = path.join(__dirname, '..');
const workflow = JSON.parse(fs.readFileSync(path.join(racine, 'workflows/tri-alertes-emploi.json'), 'utf8'));

const NOEUDS = {
  'Parser LinkedIn': 'parsers/linkedin.js',
  'Parser Indeed': 'parsers/indeed.js',
  'Parser HelloWork': 'parsers/hellowork.js',
  'Pré-filtre': 'regles/prefiltre.js',
  'Préparer le prompt': 'regles/preparer-prompt.js',
  'Lire la réponse': 'regles/lire-reponse.js',
};
// Fins de ligne et espaces de fin ignorés : seules les vraies différences comptent
const normaliser = (code) => code.replace(/\r\n/g, '\n').split('\n').map((l) => l.trimEnd()).join('\n').trim();

for (const [nom, fichier] of Object.entries(NOEUDS)) {
  test(`Workflow : le nœud « ${nom} » contient exactement ${fichier}`, () => {
    const noeud = workflow.nodes.find((n) => n.name === nom);
    assert.ok(noeud, `nœud « ${nom} » absent du workflow exporté`);
    const attendu = normaliser(fs.readFileSync(path.join(racine, fichier), 'utf8'));
    assert.equal(normaliser(noeud.parameters.jsCode), attendu,
      `Le code du nœud diffère de ${fichier} : recopie le fichier dans n8n puis ré-exporte le workflow`);
  });
}
