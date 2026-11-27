// Parser LinkedIn v2 : part du lien de chaque offre et remonte les lignes
const offres = [];
const dejaVues = new Set(); // clés déjà rencontrées (dédoublonnage)

// Lignes "badges" qui peuvent s'intercaler entre le lieu et le lien
const BADGES = [
  /recrute activement/i,
  /^postulez/i,
  /ancien(ne)?s? (collègue|élève)/i,
  /candidature simplifiée/i,
  /relations?$/i,
];
const estBadge = (ligne) => BADGES.some((re) => re.test(ligne));

for (const item of $input.all()) {
  const mail = item.json;
  const texte = (mail.text || '').replace(/\r\n/g, '\n');

  for (const bloc of texte.split(/\n-{10,}\n/)) {
    // Lignes non vides du bloc, sans espaces autour
    const lignes = bloc.split('\n').map((l) => l.trim()).filter((l) => l);

    // Ligne contenant le lien de l'offre
    const iLien = lignes.findIndex((l) => /linkedin\.com\/comm\/jobs\/view\/\d+/.test(l));
    if (iLien === -1) continue;
    const idOffre = lignes[iLien].match(/jobs\/view\/(\d+)/)[1];

    // Remonte depuis le lien en sautant les badges
    let i = iLien - 1;
    while (i >= 0 && estBadge(lignes[i])) i--;

    // Les 3 lignes au-dessus : intitulé, entreprise, lieu
    const lieu = lignes[i] || '';
    const entreprise = lignes[i - 1] || '';
    const intitule = lignes[i - 2] || '';

    // Dédoublonnage : on ne garde que la première occurrence
    const cle = `linkedin-${idOffre}`;
    if (dejaVues.has(cle)) continue;
    dejaVues.add(cle);

    // Garde-fou : signale les extractions suspectes
    const suspect = !intitule || /votre alerte|offres d.emploi|http/i.test(intitule + entreprise + lieu);

    offres.push({
      json: {
        source: 'LinkedIn',
        intitule,
        entreprise,
        lieu,
        lien: `https://www.linkedin.com/jobs/view/${idOffre}/`,
        cle,
        mailId: mail.id,
        dateReception: mail.date,
        aVerifier: suspect,
      },
    });
  }
}

return offres;
