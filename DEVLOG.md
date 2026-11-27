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
 