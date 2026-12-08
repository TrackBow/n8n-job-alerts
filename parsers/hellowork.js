// Parser HelloWork v2 : lit le HTML du mail et repère les offres grâce à leurs liens.
// Même principe que parsers/linkedin.js : une fonction pure + deux adaptateurs (n8n / tests).

// Décode les entités HTML courantes (&amp; &eacute; &#39; &#x27; ...)
const ENTITES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  rsquo: "'", lsquo: "'", euro: '€', eacute: 'é', egrave: 'è', ecirc: 'ê',
  agrave: 'à', acirc: 'â', ccedil: 'ç', ocirc: 'ô', ucirc: 'û', ugrave: 'ù',
  icirc: 'î', iuml: 'ï', oelig: 'œ', middot: '·',
};
const decodeEntites = (s) =>
  s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return String.fromCodePoint(code);
    }
    return ENTITES[e.toLowerCase()] ?? m;
  });

// Un lien HelloWork ressemble à https://emails.hellowork.com/clic/.../<base64>
// Le dernier segment, décodé, contient la vraie adresse de l'offre.
const decodeLien = (url) => {
  const segment = url.split('/').pop();
  try {
    return Buffer.from(segment, 'base64url').toString('utf8');
  } catch (e) {
    return '';
  }
};

const MARQUEUR = /⟦([^⟧]*)⟧/g; // repère les liens que l'on a laissés dans le texte

// mails : [{ id, date, html }]  ->  offres : [{ source, intitule, ... }]
function extraireOffresHellowork(mails) {
  const offres = [];
  const dejaVues = new Set();

  for (const mail of mails) {
    let html = mail.html || '';

    // 1. Supprime ce qui n'est pas du contenu visible
    html = html.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, '');
    // 2. Remplace chaque lien par son texte suivi d'un marqueur ⟦adresse⟧
    html = html.replace(/<a\b[^>]*href=["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi,
      (m, href, texte) => `${texte} ⟦${href}⟧`);
    // 3. Les fins de blocs deviennent des retours à la ligne, les autres balises disparaissent
    html = html.replace(/<(br|\/p|\/div|\/td|\/tr|\/table|\/h\d|\/li)\b[^>]*>/gi, '\n');
    const texte = decodeEntites(html.replace(/<[^>]+>/g, ' '));

    const lignes = texte.split('\n')
      .map((l) => l.replace(/\s+/g, ' ').trim())
      .filter((l) => l);

    for (let i = 0; i < lignes.length; i++) {
      // Cherche un lien "titre d'offre" sur cette ligne
      const liens = [...lignes[i].matchAll(MARQUEUR)].map((m) => decodeLien(m[1]));
      const cible = liens.find((l) => /\/emplois\/\d+\.html/.test(l) && /utm_content=[^&]*title/.test(l));
      if (!cible) continue;

      const idOffre = cible.match(/\/emplois\/(\d+)\.html/)[1];
      let intitule = lignes[i].replace(MARQUEUR, '').trim();
      if (!intitule && i > 0) intitule = lignes[i - 1].replace(MARQUEUR, '').trim();

      // Lignes d'informations jusqu'au bouton "Voir l'offre"
      const infos = [];
      for (let j = i + 1; j < lignes.length && j <= i + 10; j++) {
        if (/voir l.offre/i.test(lignes[j])) break;
        const propre = lignes[j].replace(MARQUEUR, '').replace(/\|/g, ' ').replace(/\s+/g, ' ').trim();
        if (!propre || /super recruteur/i.test(propre)) continue;
        infos.push(propre);
      }

      const lieu = infos.find((l) => / - \d{2,3}$/.test(l) || /\(\d{2,3}\)$/.test(l)) || '';
      const contrat = infos.find((l) => /^(CDI|CDD|Intérim|Stage|Alternance|Freelance|Indépendant)/i.test(l)) || '';
      const salaire = infos.find((l) => l.includes('€')) || '';
      const entreprise = infos.find((l) => l !== lieu && l !== contrat && l !== salaire) || '';

      const cle = `hellowork-${idOffre}`;
      if (dejaVues.has(cle)) continue;
      dejaVues.add(cle);

      offres.push({
        source: 'HelloWork',
        intitule,
        entreprise,
        lieu,
        contrat,
        salaire,
        liste: /utm_campaign=jobalert_connexes/.test(cible) ? 'suggestion' : 'alerte',
        lien: `https://www.hellowork.com/fr-fr/emplois/${idOffre}.html`,
        cle,
        mailId: mail.id,
        dateReception: mail.date,
        aVerifier: !intitule || !entreprise || !lieu,
      });
    }
  }
  return offres;
}

// ---------- Adaptateurs ----------
if (typeof module !== 'undefined') module.exports = { extraireOffresHellowork };
if (typeof $input !== 'undefined') {
  return extraireOffresHellowork($input.all().map((item) => item.json)).map((json) => ({ json }));
}
