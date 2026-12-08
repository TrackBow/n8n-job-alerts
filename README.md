# n8n-job-alerts

[![CI](https://github.com/TrackBow/n8n-job-alerts/actions/workflows/ci.yml/badge.svg)](https://github.com/TrackBow/n8n-job-alerts/actions/workflows/ci.yml)

Tri automatique de mes alertes emploi Gmail (LinkedIn, Indeed, HelloWork) : extraction des offres, pré-filtre par règles, classement par un **LLM local**, puis export dans une **Google Sheet**. Le tout avec **n8n** auto-hébergé dans **Docker**, 100 % gratuit.

![Workflow n8n](docs/captures/workflow.png)

## Résultats

- **44 %** des offres écartées par le pré-filtre, sans appel au LLM (28 sur 64 lors de la mise au point).
- **~10 s** par offre classée par le LLM (modèle chargé).
- **2 à 4 min** par exécution en fonctionnement normal, 5 exécutions par jour.
- Sur 109 offres soumises au LLM, 35 écartées et 74 conservées lors du premier passage réel.

## Objectif

1. Lire les alertes emploi reçues sur Gmail.
2. Extraire chaque offre : intitulé, entreprise, lieu, contrat, salaire, lien.
3. Pré-filtrer par règles (stage, alternance, technos de niche, zone géographique), puis faire classer le reste par un LLM : *à regarder* ou *à écarter*, avec une courte justification.
4. Ajouter les offres retenues dans une Google Sheet, sans doublons.

Contrainte : 100 % gratuit (pas d'API payante, LLM local).

## Architecture

```
Planification ─┐
               ├→ Gmail (lecture) ─┬→ Switch ─┬─ LinkedIn  → Parser LinkedIn  ─┐
Manuel ────────┘                   │          ├─ Indeed    → Parser Indeed    ─┼→ Merge → Pré-filtre → À juger ?
                                   │          ├─ HelloWork → Parser HelloWork ─┘                           │ oui
                                   │          └─ Fallback (expéditeur inconnu, ignoré)                     ▼
                                   │                                     Clés existantes (Sheet) → Retirer les doublons
                                   │                                                                       ▼
                                   │                                     Préparer le prompt → Ollama → Lire la réponse
                                   │                                                                       ▼
                                   │                                     À regarder ? ── oui → Ajout dans la Google Sheet
                                   └→ Gmail : libellé « n8n-traite »
```

- **Parseurs** : un par source, chacun traduit le format de son mail vers un format d'offre commun. Ajouter une source = une branche de Switch + un parseur.
- **Pré-filtre** : règles déterministes (contrat, technos de niche, lieu). Il n'écarte que ce qui est certain et laisse les cas douteux au LLM.
- **Dédoublonnage** : les clés des offres déjà présentes dans la Sheet sont relues avant l'appel au LLM, pour ne jamais classer deux fois la même offre.
- **LLM** : `gemma3:4b` via l'API HTTP d'Ollama, sortie JSON imposée par un schéma, température 0.
- **Mails traités** : le libellé Gmail `n8n-traite` est ajouté une fois le traitement terminé, et ces mails sont exclus des recherches suivantes.
- **Planification** : exécution automatique à 9 h, 12 h, 15 h, 18 h et 21 h.
- **Alerte d'erreur** : un second workflow envoie un e-mail HTML si une exécution planifiée échoue.

## Choix techniques

- **Règles avant le LLM** : un modèle local est lent. Écarter d'abord tout ce qui est certain (≈ 44 % des offres) réduit d'autant le temps de traitement, et garde le LLM pour les cas où il apporte vraiment quelque chose.
- **Dédoublonnage avant le LLM, pas après** : même logique, le modèle n'est jamais appelé sur une offre déjà connue.
- **Température 0 + schéma JSON** : des réponses reproductibles et toujours lisibles par le nœud suivant, sans parsing fragile.
- **Image n8n figée (2.46.6)** : une mise à jour de n8n ne casse pas le workflow sans prévenir.
- **Code des nœuds versionné et testé** : chaque fichier de `parsers/` et `regles/` contient une fonction « pure » (testable avec Node.js) et deux adaptateurs : le même fichier est collé tel quel dans le nœud Code de n8n et importé par les tests. Un test vérifie que le code du workflow exporté est identique aux fichiers du dépôt.

## Tests et intégration continue

```bash
node --test
```

- **28 tests** (`node --test`, sans dépendance) : les 3 parseurs sur des mails d'exemple construits à la main (aucune donnée personnelle ni lien de suivi), le pré-filtre (contrat, technos de niche, zone) et la cohérence entre le workflow exporté et le code du dépôt.
- **GitHub Actions** (`.github/workflows/ci.yml`), à chaque push : validation du `docker-compose.yml`, vérification des workflows exportés (JSON valide, pas de données épinglées, d'identifiants ni de données personnelles), tests, recherche de secrets dans tout l'historique avec gitleaks.

## Stack

- n8n 2.46.6 (image Docker figée), base SQLite dans un volume Docker
- Docker Desktop (WSL 2), Docker Compose
- Gmail et Google Sheets via OAuth2 (projet Google Cloud dédié)
- Ollama sous Windows, modèle `gemma3:4b`, appelé depuis le conteneur via `host.docker.internal`

## Structure du dépôt

```
docker-compose.yml   # service n8n
.env.example         # variables à renseigner (le .env n'est jamais commité)
parsers/             # extraction des offres : linkedin.js, indeed.js, hellowork.js
regles/              # pré-filtre et appel au LLM : prefiltre.js, preparer-prompt.js, lire-reponse.js
workflows/           # export des workflows n8n (tri des alertes, alerte d'erreur)
scripts/             # nettoyer-export.mjs : nettoyage des exports de workflows avant commit (--verifier pour la CI)
tests/               # tests node --test et mails d'exemple (fixtures)
.github/workflows/   # CI GitHub Actions
docs/captures/       # captures d'écran
DEVLOG.md            # journal de bord, session par session
```

## Lancer le projet

Prérequis : Docker Desktop, Ollama avec le modèle `gemma3:4b` (`ollama pull gemma3:4b`).

```bash
git clone https://github.com/TrackBow/n8n-job-alerts.git
cd n8n-job-alerts
cp .env.example .env
docker compose up -d
```

n8n est ensuite accessible sur http://localhost:5678 (uniquement depuis la machine locale).

### Variables d'environnement

| Variable | Rôle |
|---|---|
| `N8N_VERSION` | Version de l'image n8n utilisée (`2.46.6`) |
| `N8N_ENCRYPTION_KEY` | Clé de chiffrement des identifiants enregistrés dans n8n. À générer une seule fois (`openssl rand -hex 32`) et à conserver : sans elle, les identifiants ne peuvent plus être déchiffrés. |

### Identifiants Google

1. Créer un projet sur Google Cloud Console et activer les API Gmail et Google Sheets.
2. Créer un identifiant OAuth 2.0 (application Web) avec l'URL de redirection fournie par n8n.
3. Renseigner le Client ID et le Client Secret dans les credentials Gmail et Google Sheets de n8n.

### Importer les workflows

Dans n8n : *Workflows → Import from file* → choisir les fichiers de `workflows/`.

Les exports sont anonymisés : remplacer `ID_DE_TA_GOOGLE_SHEET`, `ID_DU_LIBELLE_n8n-traite` et `ton.adresse@gmail.com`, sélectionner ses propres credentials, puis choisir « Alerte erreurs » comme *Error Workflow* dans les paramètres du workflow principal.

## Avancement

Projet développé en sessions courtes, détail dans [DEVLOG.md](DEVLOG.md).

- [x] Session 1 : n8n auto-hébergé avec Docker Compose, données persistantes
- [x] Session 2 : connexion Gmail et Google Sheets (OAuth2)
- [x] Session 3 : extraction des offres (3 parseurs, une ligne par offre)
- [x] Session 4 : classement par règles puis LLM local
- [x] Session 5 : dédoublonnage, planification, libellé Gmail, alerte d'erreur par e-mail
- [x] Session 6 : export des workflows, tests (`node --test`), CI GitHub Actions
- [ ] Zone géographique : liste officielle des communes du Nord au lieu de listes de villes
- [ ] Lecture de la page de l'offre (niveau d'expérience, stages non signalés dans l'intitulé)
- [ ] Mesure de la précision du LLM sur un jeu d'offres étiquetées à la main

## Limites connues

- Configuration pensée pour Windows (Ollama hors conteneur, Docker Desktop + WSL 2).
- Les parseurs dépendent du format HTML des mails : un changement chez LinkedIn, Indeed ou HelloWork peut les casser.
- Les alertes d'expéditeurs inconnus sont ignorées (branche Fallback).
- La précision du pré-filtre et du LLM n'a pas encore été mesurée formellement : les offres écartées ne sont pas conservées, les faux négatifs sont donc inconnus.
- Seuls l'intitulé, l'entreprise et le lieu sont lus : un stage ou une exigence de 5 ans mentionnés uniquement dans la description passent le filtre.
- Une ville absente des listes est laissée au LLM, qui la garde souvent (offres à Rennes ou Toulouse retenues).
- Fonctionne uniquement quand le PC est allumé (Docker et Ollama lancés) ; une exécution manquée est rattrapée à la suivante.
- Application Google en mode Test : les autorisations OAuth expirent tous les 7 jours et doivent être reconnectées.
