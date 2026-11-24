# n8n-job-alerts

Projet en cours, développé en sessions courtes. Avancement détaillé dans [DEVLOG.md](DEVLOG.md).

Tri automatique de mes alertes emploi (HelloWork, LinkedIn, Indeed, APEC) avec **n8n** auto-hébergé dans **Docker** et un **LLM local** (Ollama).

## Objectif

1. Lire les alertes emploi reçues sur Gmail.
2. Extraire chaque offre : intitulé, entreprise, lieu, lien.
3. Pré-filtrer par règles (stage, alternance, zone géographique), puis faire classer les cas ambigus par un LLM : *à regarder* ou *à écarter*, avec une courte justification.
4. Ajouter les offres retenues dans une Google Sheet.

Contrainte : 100 % gratuit (pas d'API payante, LLM local ou niveau gratuit).

## Stack

- n8n 2.46.6 (image Docker figée), base SQLite dans un volume Docker
- Docker Desktop (WSL 2), Docker Compose
- Gmail et Google Sheets via OAuth2 *(à venir)*
- Ollama *(à venir)*

## Avancement

- [x] Session 1 : n8n auto-hébergé avec Docker Compose, données persistantes
- [ ] Session 2 : connexion Gmail et Google Sheets (OAuth2)
- [ ] Session 3 : extraction des offres
- [ ] Session 4 : classement par règles puis LLM
- [ ] Session 5 : dédoublonnage, planification, gestion d'erreurs
- [ ] Session 6 : CI, README final avec captures

## Lancer le projet

Prérequis : Docker Desktop.

```bash
git clone https://github.com/TrackBow/n8n-job-alerts.git
cd n8n-job-alerts
cp .env.example .env          # puis remplir N8N_ENCRYPTION_KEY (openssl rand -hex 32)
docker compose up -d
```

n8n est ensuite accessible sur http://localhost:5678 (uniquement depuis la machine locale).
