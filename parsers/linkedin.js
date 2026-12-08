// Parser LinkedIn v3 : part du lien de chaque offre et remonte les lignes.
//
// Le même fichier sert à deux endroits :
//   - dans n8n : on colle tout le fichier dans le nœud Code « Parser LinkedIn » ;
//   - dans les tests : `require('./parsers/linkedin.js')` donne accès à la fonction.
// La logique est dans une fonction « pure » (entrée -> sortie, sans $input),
// et deux petits adaptateurs en bas du fichier la branchent à chaque contexte.

// Lignes "badges" qui peuvent s'intercaler entre le lieu et le lien
const BADGES = [
  /recrute activement/i,
  /^postulez/i,
  /ancien(ne)?s? (collègue|élève)/i,
  /candidature simplifiée/i,
  /relations?$/i,
];
const estBadge = (ligne) => BADGES.some((re) => re.test(ligne));

// mails : [{ id, date, text }]  ->  offres : [{ source, intitule, ... }]
function extraireOffresLinkedin(mails) {
  const offres = [];
  const dejaVues = new Set(); // clés déjà rencontrées (dédoublonnage)

  for (const mail of mails) {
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
        source: 'LinkedIn',
        intitule,
        entreprise,
        lieu,
        lien: `https://www.linkedin.com/jobs/view/${idOffre}/`,
        cle,
        mailId: mail.id,
        dateReception: mail.date,
        aVerifier: suspect,
      });
    }
  }
  return offres;
}

// ---------- Adaptateurs ----------
// Node.js (tests) : on exporte la fonction. `module` n'existe pas dans n8n, d'où le test.
if (typeof module !== 'undefined') module.exports = { extraireOffresLinkedin };
// n8n : $input existe, on lit les mails et on renvoie des items { json }.
if (typeof $input !== 'undefined') {
  return extraireOffresLinkedin($input.all().map((item) => item.json)).map((json) => ({ json }));
}
