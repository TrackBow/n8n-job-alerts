// Tests du pré-filtre (contrat, technos de niche, zone) : node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const { appliquerPrefiltre, evaluerLieu } = require('../regles/prefiltre.js');

// Fabrique une offre minimale et renvoie le résultat du pré-filtre
const filtrer = (intitule, lieu = 'Lille - 59', contrat = '') =>
  appliquerPrefiltre([{ intitule, lieu, contrat }])[0];

test('Contrat : stage, alternance et internship sont écartés', () => {
  assert.equal(filtrer('Stage - Développeur Python').raisonFiltre, 'Contrat : stage');
  assert.equal(filtrer('Data Engineer en alternance').raisonFiltre, 'Contrat : alternance');
  assert.equal(filtrer('AI Engineer Intern').raisonFiltre, 'Contrat : stage (internship)');
  assert.equal(filtrer('Développeur', 'Lille - 59', 'Alternance').filtre, 'ecarte');
});

test('Contrat : "apprentissage automatique" n\'est PAS de l\'alternance', () => {
  assert.equal(filtrer('Ingénieur en apprentissage automatique').filtre, 'a_juger');
  assert.equal(filtrer("Contrat d'apprentissage - Développeur").filtre, 'ecarte');
});

test('Technos de niche : Sage X3, SAP, COBOL, AS400, WinDev sont écartés', () => {
  for (const intitule of ['Développeur Sage X3 H/F', 'Consultant SAP ABAP', 'Analyste Développeur COBOL',
    'Développeur AS400 / RPG', 'Développeur WinDev']) {
    assert.equal(filtrer(intitule).filtre, 'ecarte', intitule);
    assert.match(filtrer(intitule).raisonFiltre, /^Techno de niche/, intitule);
  }
});

test('Technos de niche : pas de faux positif', () => {
  for (const intitule of ['Développeur Python', 'Ingénieur IA générative', 'Data Engineer Databricks',
    'Développeur Java Spring', 'Sage-femme numérique ?']) {
    assert.equal(filtrer(intitule).filtre, 'a_juger', intitule);
  }
});

test('Zone : département 59 accepté, autres départements écartés', () => {
  assert.equal(evaluerLieu('Lille - 59').zone, 'zone');
  assert.equal(evaluerLieu('Roubaix (59)').zone, 'zone');
  assert.equal(evaluerLieu('Paris (75)').zone, 'hors_zone');
  assert.equal(evaluerLieu('Bordeaux - 33').zone, 'hors_zone');
});

test('Zone : villes sans département, Belgique proche, télétravail', () => {
  assert.equal(evaluerLieu("Villeneuve-d'Ascq").zone, 'zone');
  assert.equal(evaluerLieu('Charleroi, Région wallonne, Belgique').zone, 'zone');
  assert.equal(evaluerLieu('Mons-en-Barœul').zone, 'zone');
  assert.equal(evaluerLieu('Mons').zone, 'zone');
  assert.equal(evaluerLieu('Télétravail').zone, 'zone');
  assert.equal(evaluerLieu('Courbevoie').zone, 'hors_zone');
  assert.equal(evaluerLieu('Bruxelles').zone, 'hors_zone');
});

test('Zone : ville inconnue laissée au LLM (limite connue, voir v1.2)', () => {
  assert.equal(evaluerLieu('Élancourt').zone, 'inconnu');
  assert.equal(evaluerLieu('').zone, 'inconnu');
});

test('Une offre hors zone est écartée avec sa raison', () => {
  const r = filtrer('Développeur Python', 'Lyon');
  assert.equal(r.filtre, 'ecarte');
  assert.equal(r.raisonFiltre, 'Hors zone : lyon');
});
