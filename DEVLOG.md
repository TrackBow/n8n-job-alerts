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
Ce que j'ai compris

Image et conteneur Une image est un paquet figé, en lecture seule, qui contient un mini-système Linux, les dépendances et l'application déjà installée. Elle est construite en couches empilées (système de base, bibliothèques, application) et identifiée par un tag (2.46.6, latest) et un digest (empreinte sha256: unique et immuable). Un conteneur est une image en cours d'exécution, avec une couche modifiable par-dessus. On peut créer plusieurs conteneurs à partir d'une même image (comme plusieurs objets à partir d'une classe), et un conteneur vit tant que son programme principal tourne : hello-world affiche un message puis passe en Exited (0), alors que n8n est un serveur qui reste Up. Supprimer un conteneur ne touche pas à l'image, et le recréer prend moins d'une seconde.

Pourquoi un conteneur est plus léger qu'une machine virtuelle Une VM émule un ordinateur complet avec son propre système d'exploitation (plusieurs Go, démarrage en minutes). Un conteneur partage le noyau du système hôte et n'isole que l'application et ses fichiers (quelques Mo, démarrage en secondes). Sous Windows, Docker Desktop utilise une seule VM Linux (WSL 2), qui nécessite la virtualisation matérielle du processeur, et tous les conteneurs tournent dedans.

Client et daemon La commande docker est un client qui envoie des ordres. Le daemon (moteur Docker, dans la VM WSL 2) fait le vrai travail : télécharger les images, créer et lancer les conteneurs, gérer les volumes et les réseaux. Docker Desktop n'est qu'une interface graphique pour ce même daemon.

**Temps passé :**
Environ 2h

