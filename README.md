# n8n-job-alerts

Projet en cours, développé en sessions courtes. Avancement détaillé dans [DEVLOG.md](DEVLOG.md).

Tri automatique de mes alertes emploi (LinkedIn, Indeed, HelloWork) avec **n8n** auto-hébergé dans **Docker** et un **LLM local** (Ollama).

## Objectif

1. Lire les alertes emploi reçues sur Gmail.
2. Extraire chaque offre : intitulé, entreprise, lieu, contrat, salaire, lien.
3. Pré-filtrer par règles (stage, alternance, zone géographique), puis faire classer le reste par un LLM : *à regarder* ou *à écarter*, avec une courte justification.
4. Ajouter les offres retenues dans une Google Sheet.

Contrainte : 100 % gratuit (pas d'API payante, LLM local).

## Architecture

```
Déclencheur → Gmail → Switch ─┬─ LinkedIn  → Parser LinkedIn  ─┐
                              ├─ Indeed    → Parser Indeed    ─┼→ Merge → Pré-filtre → À juger ? ─┬─ oui → LLM (Ollama) → Google Sheets
                              ├─ HelloWork → Parser HelloWork ─┘                                └─ non → écartée
                              └─ Fallback (expéditeur inconnu)
```

- **Parseurs** : un par source, chacun traduit le format de son mail vers un format d'offre commun. Ajouter une source = une branche de Switch + un parseur.
- **Pré-filtre** : règles déterministes (contrat, lieu). Il n'écarte que ce qui est certain et laisse les cas douteux au LLM. Environ 44 % des offres sont écartées sans appel au modèle.
- **LLM** : `gemma3:4b` via l'API HTTP d'Ollama, sortie JSON imposée par un schéma, température 0.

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
DEVLOG.md            # journal de bord, session par session
```

## Avancement

- [x] Session 1 : n8n auto-hébergé avec Docker Compose, données persistantes
- [x] Session 2 : connexion Gmail et Google Sheets (OAuth2)
- [x] Session 3 : extraction des offres (3 parseurs, une ligne par offre)
- [x] Session 4 : classement par règles puis LLM local
- [ ] Session 5 : dédoublonnage, planification, gestion d'erreurs, optimisation du temps de réponse du LLM
- [ ] Session 6 : CI, export du workflow, README final avec captures

## Lancer le projet

Prérequis : Docker Desktop, Ollama avec le modèle `gemma3:4b` (`ollama pull gemma3:4b`).

```bash
git clone https://github.com/TrackBow/n8n-job-alerts.git
cd n8n-job-alerts
cp .env.example .env          # puis remplir N8N_ENCRYPTION_KEY (openssl rand -hex 32)
docker compose up -d
```

n8n est ensuite accessible sur http://localhost:5678 (uniquement depuis la machine locale).
