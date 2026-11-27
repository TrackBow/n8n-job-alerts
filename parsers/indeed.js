// Parser Indeed : chaque offre est un paragraphe qui se termine par son lien
const offres = [];
const dejaVues = new Set();

// Transforme un texte en identifiant simple : "Acteam IT" -> "acteam-it"
const slug = (s) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
   .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

for (const item of $input.all()) {
  const mail = item.json;
  const texte = (mail.text || '').replace(/\r\n/g, '\n');

  // Paragraphes = blocs séparés par au moins une ligne vide
  for (const para of texte.split(/\n\s*\n/)) {
    const lignes = para.split('\n').map((l) => l.trim()).filter((l) => l);
    if (lignes.length < 3) continue;

    // Une offre se termine par un lien Indeed de type rc/clk ou pagead/clk
    const lienBrut = lignes[lignes.length - 1];
    if (!/^https:\/\/\w+\.indeed\.com\/(rc|pagead)\/clk/.test(lienBrut)) continue;

    const intitule = lignes[0];

    // "Entreprise - Lieu" : on coupe au DERNIER " - "
    const ligne2 = lignes[1];
    const coupe = ligne2.lastIndexOf(' - ');
    const entreprise = coupe > -1 ? ligne2.slice(0, coupe) : ligne2;
    const lieu = coupe > -1 ? ligne2.slice(coupe + 3) : '';

    // Salaire : une ligne du type "De 40 000 € à 50 000 € par an"
    const salaire = lignes.slice(2, -1).find((l) =>
      /\d[\d\s\u202f\u00a0]*€.*par (an|mois|semaine|jour|heure)/i.test(l)) || '';

    // Lien propre et clé : via l'identifiant jk si présent
    const jk = (lienBrut.match(/[?&]jk=([a-f0-9]+)/) || [])[1];
    const lien = jk ? `https://fr.indeed.com/viewjob?jk=${jk}` : lienBrut;
    const cle = jk ? `indeed-${jk}` : `indeed-${slug(intitule)}-${slug(entreprise)}`;

    if (dejaVues.has(cle)) continue;
    dejaVues.add(cle);

    offres.push({
      json: {
        source: 'Indeed',
        intitule,
        entreprise,
        lieu,
        salaire,
        lien,
        cle,
        mailId: mail.id,
        dateReception: mail.date,
        aVerifier: !lieu || /http|offres/i.test(intitule + entreprise),
      },
    });
  }
}

return offres;