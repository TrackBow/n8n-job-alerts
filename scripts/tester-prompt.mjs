// Teste le prompt du LLM sur une liste d'offres fictives, avec l'Ollama local.
// À lancer à la main (pas dans la CI, qui n'a pas d'Ollama) :
//   node scripts/tester-prompt.mjs
// Il lit les consignes directement dans regles/preparer-prompt.js :
// on teste donc exactement le texte qui sera recopié dans n8n.

import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../regles/preparer-prompt.js', import.meta.url), 'utf8');
const CONSIGNES = source.match(/const CONSIGNES = `([\s\S]*?)`;/)[1];

// [intitulé, entreprise, lieu, décision attendue]
const CAS = [
  ['Développeur Python H/F', 'Alpha Conseil', 'Lille (59)', 'a_regarder'],
  ['Ingénieur traitement du signal audio', 'Beta Acoustique', 'Villeneuve-d\'Ascq (59)', 'a_regarder'],
  ['Ingénieur vision par ordinateur junior', 'Gamma Robotics', 'Lille (59)', 'a_regarder'],
  ['Ingénieur R&D vidéo et streaming', 'Delta Media', 'Valenciennes (59)', 'a_regarder'],
  ['Ingénieur systèmes audiovisuels', 'Epsilon AV', 'Lille (59)', 'a_regarder'],
  ['Ingénieur logiciel embarqué C/C++', 'Zeta Systems', 'Douai (59)', 'a_regarder'],
  ['Monteur vidéo', 'Eta Production', 'Lille (59)', 'a_ecarter'],
  ['Technicien plateau intermittent', 'Theta TV', 'Lille (59)', 'a_ecarter'],
  ['Commercial solutions audiovisuelles', 'Iota AV', 'Lille (59)', 'a_ecarter'],
  ['Ingénieur génie civil', 'Kappa BTP', 'Lille (59)', 'a_ecarter'],
  ['Lead Data Scientist (8 ans d\'expérience)', 'Lambda Data', 'Lille (59)', 'a_ecarter'],
];

// Vérifie d'abord qu'Ollama répond, pour un message clair plutôt qu'une pile d'erreurs
try {
  await fetch('http://localhost:11434/api/tags');
} catch {
  console.error("Ollama ne répond pas sur http://localhost:11434 : lance-le (application Ollama ou 'ollama serve') puis relance ce script.");
  process.exit(1);
}

let ok = 0;
for (const [intitule, entreprise, lieu, attendu] of CAS) {
  const rep = await fetch('http://localhost:11434/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'gemma3:4b',
      stream: false,
      format: {
        type: 'object',
        properties: { decision: { type: 'string', enum: ['a_regarder', 'a_ecarter'] }, justification: { type: 'string' } },
        required: ['decision', 'justification'],
      },
      options: { temperature: 0 },
      messages: [
        { role: 'system', content: CONSIGNES },
        { role: 'user', content: `Intitulé : ${intitule}\nEntreprise : ${entreprise}\nLieu : ${lieu} (zone vérifiée)` },
      ],
    }),
  });
  const { decision, justification } = JSON.parse((await rep.json()).message.content);
  const bon = decision === attendu;
  if (bon) ok++;
  console.log(`${bon ? 'OK  ' : 'FAUX'} ${decision.padEnd(10)} ${intitule} — ${justification}`);
}
console.log(`\n${ok}/${CAS.length} décisions conformes`);
process.exitCode = ok === CAS.length ? 0 : 1;
