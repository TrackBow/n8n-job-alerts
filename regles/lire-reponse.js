// Lire la réponse : récupère la décision du LLM et la rattache à l'offre
// Mode "Run Once for Each Item" : ce code s'exécute une fois par réponse d'Ollama.

// L'offre d'origine, retrouvée grâce au lien entre items (paired item)
const offre = $('Préparer le prompt').item.json.offre;

let decision = 'a_regarder';
let justification = '';

try {
  // La réponse du modèle est une chaîne JSON dans message.content
  const reponse = JSON.parse($json.message.content);
  if (['a_regarder', 'a_ecarter'].includes(reponse.decision)) {
    decision = reponse.decision;
    justification = String(reponse.justification || '').trim();
  } else {
    justification = `Réponse LLM inattendue : ${$json.message.content}`;
  }
} catch (e) {
  // JSON invalide : on garde l'offre (en cas de doute, on regarde) et on le signale
  justification = `Réponse LLM illisible : ${String($json.message?.content).slice(0, 100)}`;
}

return {
  json: {
    ...offre,
    decision,
    justification,
    dureeLLM: Math.round(($json.total_duration || 0) / 1e9), // en secondes
  },
};
