// Préparer le prompt : construit la requête envoyée à Ollama pour chaque offre
// Règle de performance : les consignes (fixes) d'abord, l'offre (variable) à la fin.
// Ollama garde en cache le début identique d'un appel à l'autre.

const CONSIGNES = `Tu tries des offres d'emploi pour un candidat. Réponds uniquement en JSON.

Profil du candidat :
- Ingénieur diplômé en 2026 (INSA Hauts-de-France, audiovisuel et multimédia), premier emploi.
- Recherche un CDI ou CDD d'ingénieur ou de développeur : développement logiciel (Python surtout), IA / machine learning / LLM, data (data engineering, data science), traitement du signal (audio, vidéo, image), vision par ordinateur, acoustique, systèmes audiovisuels, logiciel embarqué, R&D.
- Expérience : débutant. Accepte les postes demandant jusqu'à 3 ans d'expérience.
- Zone : département du Nord (59), Hainaut belge (Mons, Tournai, Mouscron, Charleroi) et Courtrai, ou télétravail complet.
- Quand le lieu est marqué "zone vérifiée", il est dans la zone : n'écarte jamais une offre pour son lieu dans ce cas.

Décision :
- "a_regarder" si le poste est un poste technique d'ingénieur ou de développeur, dans ses domaines, compatible avec un débutant et dans la zone.
- "a_ecarter" si : poste non technique (vente, restauration, logistique, commerce…), domaine sans rapport (mécanique, BTP, chimie…), métier d'exécution de l'audiovisuel (monteur, cadreur, régisseur, technicien plateau, intermittent du spectacle), plus de 3 ans d'expérience clairement exigés (Senior, Lead, Expert, Manager, sauf mention junior), ou lieu hors zone.
- Sont dans ses domaines, par exemple : développeur, ingénieur logiciel, data ou IA, ingénieur traitement du signal, ingénieur audio ou vidéo, ingénieur vision, ingénieur R&D, ingénieur systèmes audiovisuels, ingénieur logiciel embarqué.
- En cas de doute, choisis "a_regarder".

Justification : une seule phrase de 15 mots maximum, en français.`;

// Format de réponse imposé : Ollama contraint le modèle à respecter ce schéma JSON
const FORMAT = {
  type: 'object',
  properties: {
    decision: { type: 'string', enum: ['a_regarder', 'a_ecarter'] },
    justification: { type: 'string' },
  },
  required: ['decision', 'justification'],
};

return $input.all().map((item) => {
  const o = item.json;
  const description = [
    `Intitulé : ${o.intitule}`,
    `Entreprise : ${o.entreprise || 'non précisée'}`,
    // Le pré-filtre a déjà vérifié le lieu : on le dit au modèle pour qu'il ne le rejuge pas
    `Lieu : ${o.lieu || 'non précisé'} (${o.zone === 'zone' ? 'zone vérifiée' : 'zone à vérifier'})`,
    o.contrat ? `Contrat : ${o.contrat}` : '',
    o.salaire ? `Salaire : ${o.salaire}` : '',
  ].filter(Boolean).join('\n');

  return {
    json: {
      offre: o, // on garde l'offre complète pour la suite
      requete: {
        model: 'gemma3:4b',
        stream: false,          // réponse complète en une fois
        keep_alive: '10m',      // garde le modèle en mémoire 10 min entre les appels
        format: FORMAT,
        options: { temperature: 0 }, // réponses déterministes
        messages: [
          { role: 'system', content: CONSIGNES },
          { role: 'user', content: description },
        ],
      },
    },
  };
});
