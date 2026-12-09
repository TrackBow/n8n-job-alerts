# DEVLOG — Tri automatique des alertes emploi avec n8n

Journal de bord : ce que j'ai fait, ce qui a cassé, ce que j'ai appris.
Une entrée par session, écrite à chaud (5 minutes suffisent).

---

## Session 1 — Docker Desktop + n8n en local (2026-11-24)

**Objectif :** faire tourner n8n dans un conteneur, avec des données qui survivent à un redémarrage.

**Fait :**
- [x] Docker Desktop installé (backend WSL 2), `docker --version` et `docker compose version` OK
- [x] `docker run hello-world` OK
- [x] `.env` créé à partir de `.env.example`, clé de chiffrement générée
- [x] `docker compose up -d` → n8n accessible sur http://localhost:5678
- [x] Compte propriétaire créé
- [x] Test de persistance : workflow créé → `docker compose down` → `up -d` → workflow toujours là

**Problèmes rencontrés / solutions :**
- Le fichier .gitignore s'appelait gitignore (sans le point) 
    Solution : ren gitignore .gitignore, puis vérification avec git status : .env n'apparaît pas dans la liste des fichiers à suivre.
- Branche créée sous le nom master au lieu de main
    Solution : git branch -m master main
- Téléchargement de l'image n8n impossible : erreurs 502 puis 503 (un code HTTP en 5xx signale une erreur côté serveur)
    Solution : utiliser la même image publiée sur Docker Hub, en remplaçant docker.n8n.io/n8nio/n8n:${N8N_VERSION} par n8nio/n8n:${N8N_VERSION}. Sans nom de domaine, Docker cherche sur Docker Hub par défaut.
- « Cannot GET /workflow/... » après le redémarrage
    Solution : attendre la ligne Editor is now accessible via: dans les logs, puis recharger.

**Ce que j'ai compris :**

Image et conteneur Une image est un paquet figé, en lecture seule, qui contient un mini-système Linux, les dépendances et l'application déjà installée. Elle est construite en couches empilées (système de base, bibliothèques, application) et identifiée par un tag (2.46.6, latest) et un digest (empreinte sha256: unique et immuable). Un conteneur est une image en cours d'exécution, avec une couche modifiable par-dessus. On peut créer plusieurs conteneurs à partir d'une même image (comme plusieurs objets à partir d'une classe), et un conteneur vit tant que son programme principal tourne : hello-world affiche un message puis passe en Exited (0), alors que n8n est un serveur qui reste Up. Supprimer un conteneur ne touche pas à l'image, et le recréer prend moins d'une seconde.

Pourquoi un conteneur est plus léger qu'une machine virtuelle Une VM émule un ordinateur complet avec son propre système d'exploitation (plusieurs Go, démarrage en minutes). Un conteneur partage le noyau du système hôte et n'isole que l'application et ses fichiers (quelques Mo, démarrage en secondes). Sous Windows, Docker Desktop utilise une seule VM Linux (WSL 2), qui nécessite la virtualisation matérielle du processeur, et tous les conteneurs tournent dedans.

Client et daemon La commande docker est un client qui envoie des ordres. Le daemon (moteur Docker, dans la VM WSL 2) fait le vrai travail : télécharger les images, créer et lancer les conteneurs, gérer les volumes et les réseaux. Docker Desktop n'est qu'une interface graphique pour ce même daemon.

**Temps passé :**
Environ 2h

---

## Session 2 — Connexion Gmail et Google Sheets (2026-11-27)
 
**Objectif :** autoriser n8n à lire mes alertes Gmail et à écrire dans une Google Sheet, puis le prouver avec un premier workflow.
 
**Fait :**
- [x] Analyse des expéditeurs des alertes : LinkedIn (`jobalerts-noreply@linkedin.com`), Indeed (`donotreply@jobalert.indeed.com`), HelloWork (`alerte@emails.hellowork.com`)
- [x] Google Sheet « Offres à examiner » créée avec ses en-têtes (date, source, intitulé, entreprise, lieu, lien, décision, justification, date d'ajout)
- [x] Projet Google Cloud `n8n-job-alerts` créé, API Gmail, Google Sheets et Google Drive activées
- [x] Écran de consentement OAuth configuré (Externe, statut Test), mon compte ajouté comme utilisateur de test
- [x] Client OAuth « Application Web » créé, URI de redirection `http://localhost:5678/rest/oauth2-credential/callback`
- [x] Credentials `Gmail perso` et `Sheets perso` créés et connectés dans n8n
- [x] Workflow « Tri alertes emploi » : déclencheur manuel → Gmail (5 derniers mails d'alerte) → Google Sheets (une ligne par mail)

### Problèmes rencontrés / solutions

**Impossible de publier l'application Google (bouton « Publier » grisé)**
- *Cause :* la publication exige une page d'accueil, une politique de confidentialité et un domaine autorisé publics. `localhost` n'est pas un domaine valide.
- *Décision :* rester en mode Test pour l'instant. Conséquence : l'autorisation expire tous les 7 jours, il faut reconnecter les credentials (« Sign in with Google »). À trancher en session 5 : publier avec GitHub Pages, ou rester en Test avec une alerte en cas d'échec (Error Workflow).

### Ce que j'ai compris
 
**OAuth2**
OAuth2 permet à une application (n8n) d'accéder à mon compte Google sans connaître mon mot de passe. Je déclare l'application chez Google, qui lui attribue un Client ID (identifiant public) et un Client Secret (son mot de passe à elle, affiché une seule fois). Quand je clique sur « Sign in with Google », Google me demande mon accord, puis renvoie mon navigateur vers l'URI de redirection de n8n avec un code. n8n échange ce code contre un jeton d'accès (valable environ une heure) et un jeton de rafraîchissement (qui permet d'en obtenir de nouveaux). L'URI de redirection doit correspondre au caractère près, sinon Google répond `redirect_uri_mismatch`. Je peux révoquer l'accès à tout moment depuis mon compte Google.
 
**Mode Test et publication**

Une application Externe démarre en mode Test : seuls les utilisateurs de test listés peuvent s'y connecter, et l'autorisation expire au bout de 7 jours. La publication supprime cette expiration, mais demande des pages publiques et un domaine.
 
**Projet et API Google Cloud**
Tout est rangé par projet (API activées, identifiants, quotas). Activer une API, c'est allumer l'accès à un service pour ce projet.
 
**Credentials n8n**
Un credential est un identifiant enregistré une fois, chiffré dans la base avec la clé `N8N_ENCRYPTION_KEY`, et réutilisable par tous les nœuds. Enregistré ne veut pas dire connecté : il faut voir « Account connected ».
 
**Items**
Chaque nœud reçoit et renvoie une liste d'items (des objets JSON). Le nœud suivant s'exécute une fois par item, sans boucle à écrire : 1 item sort du déclencheur, 5 sortent de Gmail, le nœud Sheets tourne 5 fois.
 
**Expressions**
Tout ce qui est entre `{{ }}` est du JavaScript évalué pour chaque item, où `$json` désigne l'item en cours. Exemples : `{{ $json.Subject }}`, conversion de date avec Luxon (`DateTime.fromMillis(Number($json.internalDate)).setZone('Europe/Paris').toFormat('dd/LL/yyyy HH:mm')`), date actuelle avec `$now`. L'aperçu sous chaque champ montre le résultat pour le premier item.
 
**Horodatage Unix**
`internalDate` vaut par exemple `1795758494000` : le nombre de millisecondes écoulées depuis le 1er janvier 1970. C'est la façon standard de stocker une date en informatique ; elle arrive en texte, d'où le `Number()`.
 
**Le vrai défi de la suite**
Un mail d'alerte contient plusieurs offres, et le `snippet` n'en montre que le début. Pour extraire chaque offre, il faudra lire le corps HTML complet du mail (session 3).
 
**Constat sur mes alertes**
Je n'ai pas d'alerte APEC active, et mon alerte Indeed « job Été » génère du bruit : mieux vaut la supprimer à la source que la filtrer.
 
**Temps passé :** environ 1 h 15
 

---

## Session 3 — Extraction des offres (2026-11-27)

**Objectif :** transformer chaque mail d'alerte en une liste d'offres (une ligne par offre), quelle que soit la source.

**Fait :**
- [x] Gmail en mode complet (Simplify désactivé) : récupération des champs `text` et `html`
- [x] Jeu de test figé : 10 mails épinglés (pin data)
- [x] Nœud Switch : aiguillage par expéditeur (LinkedIn, Indeed, HelloWork) + sortie Fallback
- [x] Parser LinkedIn (version texte du mail)
- [x] Parser Indeed (version texte du mail)
- [x] Parser HelloWork (version HTML, décodage des liens de suivi en base64)
- [x] Nœud Merge : 64 offres réunies en un seul flux
- [x] Écriture dans la Google Sheet avec les nouvelles colonnes (Salaire, Contrat, Clé)
- [x] Parseurs versionnés dans `parsers/`

### Architecture

```
Déclencheur → Gmail → Switch ─┬─ LinkedIn  → Parser LinkedIn  ─┐
                              ├─ Indeed    → Parser Indeed    ─┼→ Merge → Google Sheets
                              ├─ HelloWork → Parser HelloWork ─┘
                              └─ Fallback (expéditeur inconnu)
```

Chaque parseur est un adaptateur : il traduit le format propre à une source vers un format commun (source, intitulé, entreprise, lieu, salaire, contrat, lien, clé). Ajouter une source (Welcome to the Jungle, APEC) = une recherche Gmail, une branche de Switch, un parseur. Le reste du workflow ne change pas.

### Problèmes rencontrés / solutions

**1. Parser LinkedIn v1 : champs décalés d'une ligne et lignes vides**
- *Cause :* je supposais que chaque offre formait un paragraphe séparé par des lignes vides. LinkedIn n'est pas régulier : l'en-tête de l'alerte est parfois collé à la première offre, et le lien parfois dans le même paragraphe que l'offre.
- *Solution (v2) :* raisonner en lignes et partir du lien de l'offre en remontant, en sautant les « badges » connus (« Cette entreprise recrute activement », « Postulez avec un CV », « 1 ancien collègue »…). Les 3 lignes au-dessus sont lieu, entreprise, intitulé.
- *Leçon :* un parseur s'écrit en confrontant le code aux vraies données, pas d'un seul jet.

**2. Doublons**
- *Cause :* la même offre apparaît dans plusieurs mails, et parfois deux fois dans le même mail (section « offres issues de vos autres alertes »).
- *Solution :* une clé unique par offre (`linkedin-<id>`, `indeed-<jk>`, `hellowork-<id>`) et un `Set` pour ne garder que la première occurrence. 23 offres LinkedIn → 18.

**3. Une description d'annonce prise pour un salaire (Indeed)**
- *Cause :* la règle « première ligne contenant € » était trop large.
- *Solution :* motif précis : un nombre, €, puis « par an/mois/semaine/jour/heure ». Testé sur des cas positifs et négatifs (test de non-régression).

### Ce que j'ai compris

**Structure d'un e-mail**
Un mail contient souvent deux versions : HTML (mise en page) et texte brut. Selon la source, l'une est plus facile à exploiter : LinkedIn et Indeed ont une version texte régulière, HelloWork n'est exploitable qu'en HTML. Les en-têtes (`received`, `dkim-signature`, `arc-seal`) tracent le parcours du mail et prouvent son expéditeur.

**Parseur déterministe plutôt que LLM pour l'extraction**
Un parseur donne toujours le même résultat pour la même entrée, il est testable et instantané. Un petit LLM local sur 100 Ko de HTML serait lent et ferait des erreurs. Le LLM sera réservé au jugement des offres.

**Switch et Fallback**
Le Switch envoie chaque item vers la branche dont la règle est vraie (comme un `switch/case`). La sortie Fallback récupère les cas imprévus : un système ne doit pas perdre de données en silence.

**Nettoyage des liens et clé unique**
On retire les paramètres de suivi pour obtenir un lien court et stable. La clé (`source-identifiant`) identifie une offre de façon unique et servira au dédoublonnage entre exécutions (session 5). Limite connue : une même offre publiée sur deux sites a deux clés différentes.

**Merge**
Réunit les branches en un seul flux (mode Append). Indispensable pour traiter toutes les offres ensemble (dédoublonnage, classement).

**Dates ISO 8601**
Format `2026-11-27T12:12:57.000Z`, où `Z` signifie UTC. Lecture avec `DateTime.fromISO()` (Luxon).

**Code versionné hors de n8n**
Les parseurs sont aussi dans `parsers/` : lisibles sur GitHub, modifications tracées par Git. Attention, le fichier et le nœud n8n sont deux copies indépendantes à garder synchronisées.

**Constat sur les données**
Sur 64 offres, une minorité est pertinente : beaucoup de stages, d'alternances, d'offres hors zone (Nantes, Lyon, Montréal) et de « jobs d'été ». HelloWork est la source la plus ciblée, Indeed la plus bruitée. Les données des sources peuvent être fausses (un stage marqué CDI sur HelloWork) : il faudra juger aussi sur l'intitulé.

**Temps passé :** environ 1 h 30

---

## Session 4 — Classement des offres : règles puis LLM local (2026-11-28)

**Objectif :** classer chaque offre en « à regarder » ou « à écarter », gratuitement, avec un LLM qui tourne sur mon portable.

**Fait :**
- [x] Critères définis : Nord (59), Hainaut belge (Mons, Tournai, Mouscron, Charleroi) et Courtrai, télétravail accepté, séniorité non filtrée
- [x] Pré-filtre par règles (`regles/prefiltre.js`) : stage, alternance, apprentissage, bénévolat, job d'été, lieu hors zone
- [x] Nœud If « À juger ? » : seules les offres non écartées partent au LLM
- [x] WSL 2 limité à 4 Go de RAM (`.wslconfig`) pour laisser de la place à Ollama
- [x] Ollama sous Windows, modèle `gemma3:4b` (déjà installé), `llava` supprimé (4,7 Go libérés)
- [x] Connexion conteneur n8n → Ollama via `host.docker.internal:11434`
- [x] Appel direct de l'API HTTP d'Ollama (`/api/chat`) avec sortie JSON imposée par un schéma
- [x] Nœuds `Préparer le prompt` et `Lire la réponse` (`regles/preparer-prompt.js`, `regles/lire-reponse.js`)

### Architecture

```
Merge → Pré-filtre → À juger ? ─┬─ oui → Préparer le prompt → Ollama (HTTP) → Lire la réponse → Google Sheets
                                └─ non → écartée (raison notée)
```

### Problèmes rencontrés / solutions

**1. Choix du modèle parmi ceux déjà installés**
- *Constat :* la plupart de mes modèles étaient des modèles d'embeddings (nomic-embed-text, mxbai-embed-large…), installés pour mon stage RAG. Ils transforment un texte en vecteur mais ne génèrent pas de texte : ils ne peuvent pas juger une offre.
- *Choix :* `gemma3:4b` (génération, 4 milliards de paramètres, quantifié en 4 bits).

**2. Environ 80 secondes par offre au lieu de 13**
- *Hypothèse de départ (fausse) :* le schéma JSON imposé ralentirait la génération. Hypothèse reportée à la session 5 pour être testée.

### Ce que j'ai compris

**Règles d'abord, LLM ensuite**
Les règles décident seulement quand elles sont sûres (« écarté » ou « à juger »). Ce qu'elles ne savent pas classer (lieu inconnu) part au LLM au lieu d'être jeté. Résultat : 28 offres sur 64 (44 %) écartées sans aucun appel au modèle.

**Client et serveur Ollama**
Comme Docker : la commande `ollama` envoie des requêtes HTTP à un serveur (port 11434), que n8n appelle aussi directement.

**Quantification**
Chaque poids du modèle stocké sur 4 bits au lieu de 16 : environ 4 fois plus léger, perte de qualité modérée. C'est ce qui rend un modèle de 4 milliards de paramètres utilisable sur un processeur de portable.

**Sortie structurée**
Le paramètre `format` reçoit un schéma JSON : Ollama contraint le modèle à produire exactement `{"decision": "a_regarder" | "a_ecarter", "justification": "..."}`. Avec `temperature: 0`, la même offre donne toujours la même réponse.

**Temps passé :** environ 2 h

---

## Session 5 — Fiabilisation et mise en production (2026-12-01)

**Objectif :** comprendre la lenteur du LLM, ne jamais traiter deux fois le même mail ni la même offre, planifier le workflow et être prévenu des pannes.

**Fait :**
- [x] Lenteur du LLM expliquée par l'expérience
- [x] Prompt corrigé : la zone déjà vérifiée par les règles est transmise au modèle
- [x] Libellé Gmail `n8n-traite` posé en fin d'exécution, mails marqués exclus de la recherche
- [x] Nœud If « À regarder ? » : seules les offres retenues sont écrites dans la feuille
- [x] Dédoublonnage par clé contre la feuille, avant le LLM (`Clés existantes` + `Retirer les doublons`)
- [x] Schedule Trigger : `0 9-21/3 * * *` (9 h, 12 h, 15 h, 18 h, 21 h, heure de Paris)
- [x] Mise en production et premier traitement réel à 12 h : 74 offres retenues, 49 conversations marquées
- [x] Pré-filtre enrichi : pôles d'emploi d'Île-de-France hors zone, technologies de niche écartées (Sage X3, SAP, AS400, COBOL, WinDev)
- [x] Prompt simplifié : le langage et la séniorité ne sont plus des critères
- [x] Workflow « Alerte erreurs » (Error Trigger → e-mail), testé en conditions réelles
- [x] Versions publiées dans n8n : v1.0 à v1.1.x

### Architecture

```
Schedule Trigger ─┐
Déclencheur manuel ┴→ Gmail (-label:n8n-traite) ─┬─ Switch → 3 parseurs → Merge → Pré-filtre → À juger ?
                                                 │     → Clés existantes → Retirer les doublons → Préparer le prompt
                                                 │     → Ollama → Lire la réponse → À regarder ? → Google Sheets
                                                 └─ (branche du bas, exécutée en dernier) → Marquer comme traité

En cas d'échec d'une exécution planifiée : Alerte erreurs (Error Trigger → Gmail)
```

### Problèmes rencontrés / solutions

**1. Le mystère des 70 secondes par offre**
- *Hypothèse :* le schéma JSON imposé ralentirait la génération.
- *Test :* remplacer le schéma par `format: 'json'`. Les durées ont baissé, mais le modèle a « oublié » la justification (10 tokens au lieu de 33). La vitesse d'écriture, elle, n'a pas changé.
- *Vraie cause :* les heures `created_at` des réponses, espacées d'environ 6 à 12 s alors que chaque appel affichait 50 à 90 s, montraient que toutes les requêtes partaient en même temps. Ollama les traitait une par une, et chaque durée incluait l'attente des autres.
- *Conclusion :* hypothèse infirmée. Le schéma est conservé (il garantit une réponse complète). Le vrai coût est d'environ 10 s par offre, modèle chargé.

**2. Le Batching de n8n ne rend pas les appels séquentiels**
- *Constat :* malgré *Items per Batch = 1*, les durées s'empilaient (13 s, 23 s, 32 s) : n8n n'attend pas la réponse d'un lot avant d'envoyer le suivant.
- *Solution retenue :* Ollama sert lui-même de file d'attente ; Timeout porté à 1 h pour que les dernières requêtes d'un gros lot ne soient pas coupées. Alternative si besoin : nœud Loop Over Items.

**3. Faux négatif : « Data Engineer » chez Oney (Croix) écarté**
- *Justification du LLM :* « data engineering, hors zone et non technique ». Les trois raisons étaient fausses.
- *Cause :* un modèle de 4 milliards de paramètres ne connaît pas Croix ; il invente, puis justifie après coup.
- *Solution :* transmettre l'information déjà vérifiée (`Lieu : Croix (zone vérifiée)`) et interdire au modèle d'écarter pour le lieu dans ce cas. Ajout de la data aux domaines.

**10. Bug détecté par l'alerte : « The value in the JSON Body field is not valid JSON »**
- *Contexte :* test de panne volontaire (Ollama arrêté avant l'exécution de 15 h). On attendait une connexion refusée.
- *Diagnostic :* l'erreur est arrivée avant tout appel à Ollama. `JSON.stringify($json.requete)` valait `undefined` : les items n'avaient pas de champ `requete`. En ouvrant l'exécution, la sortie de « Préparer le prompt » contenait des offres annotées par le pré-filtre.
- *Cause :* en copiant les fichiers, le code de `prefiltre.js` avait été collé dans le nœud « Préparer le prompt ».
- *Solution :* recoller le bon code. 

### Ce que j'ai compris

**Faux négatifs et faux positifs**
Pour ce projet, une bonne offre écartée (faux négatif) est bien plus grave qu'une offre inutile gardée (faux positif, 10 secondes de lecture). D'où la consigne « en cas de doute, à regarder ».

**Répartir le travail entre règles et LLM**
Chaque fois que j'ai confié au petit modèle une décision exprimable en mots-clés (zone, langage, séniorité), il l'a prise de façon incohérente. Les règles traitent ce qui est vérifiable, le LLM seulement ce qui demande d'interpréter. Et pour évaluer un filtre, il faut regarder ce qu'il rejette, pas seulement ce qu'il garde : le LLM écarte environ un tiers des offres qu'il juge (35 sur 109 au premier traitement).

**Ordre d'exécution des branches**
En mode v1, n8n exécute d'abord la branche du haut jusqu'au bout, puis celle du bas. Une erreur arrête tout. C'est une règle implicite liée à la position sur le canevas : documentée par une note collante à côté du nœud.

**Cron**
Cinq champs : minute, heure, jour du mois, mois, jour de la semaine. `0 9-21/3 * * *` = à la minute 0, de 9 h à 21 h toutes les 3 heures, tous les jours. Le fuseau vient de `GENERIC_TIMEZONE`.

**Error Workflow**
Un second workflow, déclenché par n8n quand une exécution planifiée échoue (pas une exécution manuelle). Il reçoit le nom du workflow, le dernier nœud exécuté, le message d'erreur et le lien vers l'exécution. Testé par une vraie panne : il a détecté un bug que je n'avais pas vu.

**Limites du fonctionnement sur portable**
Le workflow ne tourne que si le PC est allumé avec Docker et Ollama lancés. Une exécution manquée n'est pas rattrapée par n8n, mais les mails non marqués sont traités à la suivante. Un fonctionnement permanent demanderait une machine toujours allumée (petit serveur, VPS).

**Bilan de la mise en production :**
- Exécutions planifiées de 18 h, 21 h (1er décembre) et 9 h (2 décembre) réussies, sans aucune alerte.
- Durées : 16 min 32 s pour le rattrapage (mails laissés de côté depuis 15 h et fenêtre élargie à 14 jours), puis 4 min 23 s et 2 min 34 s en régime normal.
- 131 offres retenues dans la feuille ; un seul mail d'alerte non encore traité sur 14 jours (arrivé après l'exécution de 9 h).
- Le chiffre affiché à côté du libellé `n8n-traite` dans Gmail compte les conversations non lues, pas les mails non traités.
- 4 offres ajoutées avant les corrections (Courbevoie, La Défense, deux Sage X3) supprimées à la main : le dédoublonnage les protège, elles ne seraient jamais retraitées.

**Reste à faire :**
- [x] Tester la v1.1.1 (correction de « Préparer le prompt ») puis la publier
- [x] Remettre `newer_than:7d` après le rattrapage (rattrapage terminé le 2 décembre : à publier en v1.1.2)
- [x] E-mail d'alerte au format HTML (retours à la ligne) : fait le 3 décembre, voir ci-dessous
- [ ] Facultatif : onglet « Écartées » pour auditer le LLM et dédoublonner aussi les offres écartées

**Temps passé :** environ 4 h

---

## Session 5 bis — E-mail d'alerte en HTML (2026-12-03)

**Objectif :** rendre l'e-mail du workflow « Alerte erreurs » lisible. En mode texte, les champs arrivaient collés sur une seule ligne.

### Ce qui a été fait
- [x] Nœud Gmail passé en `Email Type : HTML`, corps mis en page (titre, tableau, lien vers l'exécution)
- [x] Message d'erreur échappé (`&`, `<`, `>`) et affiché dans un `<pre>` qui conserve les retours à la ligne
- [x] Encadré « Piste » affiché seulement si l'erreur ressemble à une expiration du jeton Google (`401`, `invalid_grant`, `unauthorized`)
- [x] Mention « sent automatically with n8n » retirée (`Append n8n Attribution` désactivé)
- [x] Testé avec les données d'exemple de l'Error Trigger, puis avec une fausse erreur épinglée ; données désépinglées, workflow publié

### Problèmes rencontrés / solutions
| Problème | Cause | Solution |
| :- | :- | :- |
| Le mail affichait le code HTML brut | `Email Type` encore sur `Text` : Gmail montre les balises au lieu de les interpréter | Passer `Email Type` sur `HTML` |
| Les données d'exemple ne testaient pas les cas difficiles | « Example Error Message » ne contient ni `<`, ni retour à la ligne, ni 401 | Épingler une fausse erreur qui contient les trois cas d'un coup |

### Ce que j'ai compris

**Échapper ce qu'on insère dans du HTML**
Un texte venu de l'extérieur (ici le message d'erreur) est inséré tel quel dans la page. Un `<` y serait lu comme le début d'une balise : c'est fréquent avec `Unexpected token '<'`, quand une API renvoie une page HTML au lieu de JSON. On remplace `&` en premier, sinon on abîmerait les `&lt;` produits ensuite. C'est le même principe que l'injection SQL ou XSS : les données ne doivent jamais être prises pour du code.

**Une alerte ne doit pas pouvoir planter**
`?.` et `??` donnent une valeur par défaut si l'erreur n'a pas de message. Une alerte qui plante elle-même ne prévient jamais personne.

**Tester avec des données choisies**
Les données d'exemple montrent que « ça marche », pas que les cas limites sont gérés. Un jeu de test conçu pour contenir les cas difficiles (caractères spéciaux, multiligne, motif 401) vérifie tout en une seule exécution.

**Mise en forme des e-mails**
Les clients mail ignorent souvent les blocs `<style>` : on met les styles directement sur les balises (`style="..."`).

**Temps passé :** environ 30 min

---

## Session 6 — Publication : export, tests, CI (2026-12-03 → 2026-12-08)

**Objectif :** rendre le projet publiable et vérifiable : workflows exportés sans données personnelles, code testé, vérifications automatiques à chaque push.

### Ce qui a été fait
- [x] Export JSON des deux workflows dans `workflows/raw/` (ignoré par Git)
- [x] Script `scripts/nettoyer-export.mjs` : retire pinData, ID de credentials, ID d'instance, et remplace l'adresse Gmail, l'ID de la Google Sheet et l'ID du libellé par des valeurs à renseigner ; mode `--verifier` pour la CI
- [x] Parseurs et pré-filtre réécrits en fonction « pure » + deux adaptateurs (n8n / Node.js) : un seul fichier, collé tel quel dans n8n et importé par les tests
- [x] Mails d'exemple (fixtures) écrits à la main sur le modèle des vrais, sans données personnelles ni liens de suivi
- [x] 28 tests `node --test` : 3 parseurs, pré-filtre (contrat, technos de niche, zone), cohérence workflow exporté / dépôt
- [x] Règle « technos de niche » ajoutée au pré-filtre (Sage, SAP, AS400, COBOL, WinDev) : elle était décrite en session 5 mais n'avait jamais été écrite
- [x] Workflow publié en v1.2.0, 3 offres de niche écartées dès la première exécution (AS400, Sage X3, COBOL)
- [x] CI GitHub Actions : `docker compose config`, vérification des exports, tests, gitleaks sur tout l'historique
- [x] README : badge CI, section tests, valeurs à remplacer après import, limites connues
- [x] Google Sheet : colonne Statut (liste déroulante) et vues filtrées « À traiter »

### Problèmes rencontrés / solutions
| Problème | Cause | Solution |
| :- | :- | :- |
| Pas de bouton « Download » dans n8n | Renommé dans n8n 2.x | Menu ⋯ → **Export JSON** |
| Données de test épinglées dans l'export « Alerte erreurs » | Error Trigger encore épinglé au moment de l'export | Retirées par le script de nettoyage ; désépinglé dans n8n |
| Offre Sage X3 revenue dans la feuille le 03/12 | La règle des technos de niche n'existait pas dans le code, malgré le DEVLOG de la session 5 | Règle écrite, testée, et test de cohérence ajouté pour que l'écart ne se reproduise pas |
| Code d'un nœud n8n impossible à tester avec Node | `$input` n'existe que dans n8n | Fonction pure + adaptateurs protégés par `typeof` |
| 2 tests en échec à la première écriture | Les tests étaient faux : salaire « par mois » bien reconnu, fixture HelloWork qui ne respectait pas le format réel | Tests et fixture corrigés |
| `node --test tests/` en erreur | Un dossier n'est pas un fichier de test | `node --test` seul trouve les fichiers `*.test.js` |
| Test de cohérence rouge après la publication de la v1.2.0 | Le nouvel export était resté dans Téléchargements sous le nom `(1).json` ; le script avait relu l'ancien | Renommer et remplacer le fichier dans `workflows/raw/` |

### Ce que j'ai compris

**Fonction pure et adaptateurs**
Une fonction qui reçoit des données et en renvoie d'autres, sans rien lire d'extérieur, se teste facilement. Le code spécifique à l'environnement (`$input` pour n8n, `module.exports` pour Node) est isolé dans deux lignes en bas du fichier, et `typeof` permet de tester l'existence d'une variable sans planter.

**Fixtures**
Un mail d'exemple doit reproduire fidèlement le format réel (sinon on teste un cas qui n'existe pas) et contenir exprès les cas difficiles : badges, doublons, entités HTML. Il ne doit jamais contenir de vraies données : les liens LinkedIn contiennent des jetons liés au compte (`otpToken`).

**Un test peut être faux**
Quand un test échoue, il faut se demander qui a raison : le code ou le test. Deux de mes premiers tests se trompaient.

**Garde-fou de cohérence**
Tester des fichiers ne sert à rien si n8n exécute autre chose. Le test qui compare le workflow exporté au dépôt a détecté tout seul un export oublié : c'est exactement l'erreur de la session 5, rendue impossible.

**Intégration continue**
À chaque push, GitHub exécute les vérifications sur une machine Linux neuve ; une étape échoue si sa commande renvoie un code différent de 0. Le vert signifie « rien de ce que je sais vérifier n'est cassé », pas « tout fonctionne » : les vrais formats de mail, le LLM et les credentials ne sont pas vérifiés. La CI ne vaut que ce que valent ses tests.

**Ce que la session de candidatures a appris sur le tri**
Sur une quarantaine d'offres retenues relues en détail, environ une sur six était accessible à un premier poste. Les exigences d'expérience et certains stages n'apparaissent que dans la description, que le workflow ne lit pas ; le champ « Exp. » de HelloWork s'est trompé plusieurs fois ; et une justification du LLM a été inventée à partir d'un intitulé mal écrit (« Leah Tech IA » jugé « adapté à un débutant »). La justification est une piste, pas une information vérifiée.

**Reste à faire (v1.3 et suite) :**
- [ ] Zone : liste officielle des communes du Nord à la place des listes de villes
- [ ] Lecture de la page de l'offre (HelloWork, Indeed) : niveau d'expérience et stages non signalés dans l'intitulé
- [ ] Onglet « Écartées » pour mesurer les faux négatifs
- [ ] Exclure de la recherche Gmail l'alerte Indeed « job Été » (ou la traiter à part)
- [ ] Post LinkedIn
- [ ] Projet 2 : serveur MCP en Python exposant la feuille d'offres

**Temps passé :** environ 1 h 30 (export le 03/12, tests et CI le 08/12)


---

## Session 7 — Élargir la recherche au-delà du dev (2026-12-09, en cours)

### Objectif
Recevoir aussi des offres liées à ma formation (traitement du signal, audio, vidéo, vision, systèmes audiovisuels) et ajouter de nouvelles sources (APEC, Welcome to the Jungle, France Travail).

### Ce qui a été fait
1. Profil APEC complété (métiers, secteurs, compétences, objectif professionnel, projet GitHub en lien) ; alertes à créer par thème : dev/IA, signal/audio/vidéo, R&D, audiovisuel technique.
2. Prompt du LLM corrigé (`regles/preparer-prompt.js`) : le profil citait déjà le traitement du signal, mais la règle de décision ne gardait que « développeur, ingénieur logiciel, data ou IA ». Ajout des domaines signal (audio, vidéo, image), vision, acoustique, embarqué, R&D, d'exemples de postes, et des métiers d'exécution de l'audiovisuel à écarter (monteur, cadreur, régisseur, technicien plateau, intermittent).
3. Nouveau script `scripts/tester-prompt.mjs` : envoie 11 offres fictives à l'Ollama local et compare les décisions aux décisions attendues. Résultat : 11/11. Il lit les consignes directement dans le fichier du dépôt ; il ne tourne pas dans la CI, qui n'a pas d'Ollama.
4. Workflow republié en v1.2.1, exporté, nettoyé : 28/28 tests.

### Problèmes rencontrés

| Problème | Cause | Solution |
| :- | :- | :- |
| `fetch failed`, `ECONNREFUSED 127.0.0.1:11434` | Ollama n'était pas lancé | Lancer Ollama ; le script affiche maintenant un message clair dans ce cas |
| Test de cohérence rouge après la modification du prompt | Normal : n8n n'avait pas encore le nouveau code | Recopier le fichier dans n8n, publier, réexporter |

### Ce que j'ai compris

**Où se règle quoi**
n8n ne cherche pas d'offres, il trie ce qui arrive dans Gmail. Élargir la recherche se fait à trois endroits : les mots-clés des alertes sur chaque site, le prompt du LLM (sinon il écarte les nouvelles offres) et un parseur par nouveau site.

**Un test de prompt facile ne prouve pas grand-chose**
Plusieurs cas reprennent presque mot pour mot les exemples du prompt. Le test montre que le modèle suit les consignes, pas qu'il tranchera bien les cas ambigus (« Ingénieur du son », « Ingénieur d'affaires audiovisuel »). Les vraies offres diront s'il faut ajouter des cas.

**Reste à faire :**
- [ ] Créer les alertes APEC, Welcome to the Jungle et France Travail
- [ ] Parseurs APEC, WTTJ et France Travail, à partir des premiers vrais mails (fixtures inventées)
- [ ] Ajouter les expéditeurs à la recherche Gmail et au Switch
- [ ] Doublons entre sites : la clé dépend de la source, la même offre vue sur deux sites donnera deux lignes
