// Tests des parseurs : node --test
// Les mails d'exemple sont dans tests/fixtures/ : construits à la main sur le modèle
// des vrais mails, sans données personnelles ni liens de suivi.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { extraireOffresLinkedin } = require('../parsers/linkedin.js');

const lireFixture = (nom) => fs.readFileSync(path.join(__dirname, 'fixtures', nom), 'utf8');
const mail = (fichier) => ({ id: 'mail-test', date: '2026-12-01T08:00:00Z', text: lireFixture(fichier) });

test('LinkedIn : extrait les 3 offres et ignore le doublon', () => {
  const offres = extraireOffresLinkedin([mail('linkedin-alerte.txt')]);
  assert.equal(offres.length, 3);
  assert.deepEqual(offres.map((o) => o.cle), ['linkedin-1000000001', 'linkedin-1000000002', 'linkedin-1000000003']);
});

test('LinkedIn : lit intitulé, entreprise et lieu au-dessus du lien', () => {
  const [premiere] = extraireOffresLinkedin([mail('linkedin-alerte.txt')]);
  assert.equal(premiere.intitule, 'Ingénieur IA Junior (H/F)');
  assert.equal(premiere.entreprise, 'Entreprise Alpha');
  assert.equal(premiere.lieu, 'Lille');
  assert.equal(premiere.aVerifier, false);
});

test('LinkedIn : saute les badges entre le lieu et le lien', () => {
  const offres = extraireOffresLinkedin([mail('linkedin-alerte.txt')]);
  assert.equal(offres[1].lieu, "Villeneuve-d'Ascq"); // 2 badges sautés
  assert.equal(offres[2].lieu, 'Charleroi, Région wallonne, Belgique'); // badge « anciens élèves »
});

test('LinkedIn : lien propre, sans paramètres de suivi', () => {
  const [premiere] = extraireOffresLinkedin([mail('linkedin-alerte.txt')]);
  assert.equal(premiere.lien, 'https://www.linkedin.com/jobs/view/1000000001/');
});

test('LinkedIn : dédoublonne aussi entre deux mails', () => {
  const offres = extraireOffresLinkedin([mail('linkedin-alerte.txt'), mail('linkedin-alerte.txt')]);
  assert.equal(offres.length, 3);
});

test('LinkedIn : un mail vide ne plante pas', () => {
  assert.deepEqual(extraireOffresLinkedin([{ id: 'x', date: '', text: '' }]), []);
});

// ---------- Indeed ----------
const { extraireOffresIndeed } = require('../parsers/indeed.js');

test('Indeed : extrait 2 offres et ignore le doublon (même jk)', () => {
  const offres = extraireOffresIndeed([mail('indeed-alerte.txt')]);
  assert.deepEqual(offres.map((o) => o.cle), ['indeed-aaaa000000000001', 'indeed-bbbb000000000002']);
});

test('Indeed : coupe "Entreprise - Lieu" au dernier tiret', () => {
  const offres = extraireOffresIndeed([mail('indeed-alerte.txt')]);
  assert.equal(offres[0].entreprise, 'Entreprise Delta');
  assert.equal(offres[0].lieu, 'Lille (59)');
  assert.equal(offres[1].entreprise, 'Epsilon - Groupe Zeta'); // tiret dans le nom de l'entreprise
  assert.equal(offres[1].lieu, 'Roubaix (59)');
});

test('Indeed : trouve la ligne de salaire (par an, par mois...)', () => {
  const offres = extraireOffresIndeed([mail('indeed-alerte.txt')]);
  assert.equal(offres[0].salaire, 'De 40 000 € à 48 000 € par an');
  assert.equal(offres[1].salaire, 'Rémunération : 3 000 € net par mois avec 13e mois');
});

test('Indeed : lien propre viewjob?jk=', () => {
  const [o] = extraireOffresIndeed([mail('indeed-alerte.txt')]);
  assert.equal(o.lien, 'https://fr.indeed.com/viewjob?jk=aaaa000000000001');
});

// ---------- HelloWork ----------
const { extraireOffresHellowork } = require('../parsers/hellowork.js');
const mailHtml = (fichier) => ({ id: 'mail-test', date: '2026-12-01T08:00:00Z', html: lireFixture(fichier) });

test('HelloWork : extrait 3 offres, ignore le doublon et le bouton "Voir l\'offre"', () => {
  const offres = extraireOffresHellowork([mailHtml('hellowork-alerte.html')]);
  assert.deepEqual(offres.map((o) => o.cle), ['hellowork-90000001', 'hellowork-90000002', 'hellowork-90000003']);
});

test('HelloWork : décode les entités HTML et lit les infos', () => {
  const [o] = extraireOffresHellowork([mailHtml('hellowork-alerte.html')]);
  assert.equal(o.intitule, 'Développeur Python H/F');
  assert.equal(o.entreprise, 'Société Eta');
  assert.equal(o.lieu, 'Lille - 59');
  assert.equal(o.contrat, 'CDI');
  assert.equal(o.salaire, '35 000 - 40 000 € / an');
  assert.equal(o.aVerifier, false);
});

test('HelloWork : saute "Super recruteur" et gère l\'apostrophe', () => {
  const offres = extraireOffresHellowork([mailHtml('hellowork-alerte.html')]);
  assert.equal(offres[1].entreprise, 'Theta Industries');
  assert.equal(offres[1].lieu, "Villeneuve-d'Ascq - 59");
});

test('HelloWork : distingue alerte et suggestion', () => {
  const offres = extraireOffresHellowork([mailHtml('hellowork-alerte.html')]);
  assert.deepEqual(offres.map((o) => o.liste), ['alerte', 'alerte', 'suggestion']);
});
