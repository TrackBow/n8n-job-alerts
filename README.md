# n8n-job-alerts

Tri automatique de mes alertes emploi Gmail (LinkedIn, Indeed, HelloWork) : extraction des offres, pré-filtre par règles, classement par un **LLM local**, puis export dans une **Google Sheet**. Le tout avec **n8n** auto-hébergé dans **Docker**, 100 % gratuit.

![Workflow n8n](docs/captures/workflow.png)

## Résultat

| | |
|---|---|
| Offres traitées | ~XX par semaine |
| Écartées par le pré-filtre (sans appel au LLM) | ~44 % |
| Précision du LLM (sur N offres étiquetées à la main) | XX / N |
| Temps moyen par offre classée par le LLM | ~X s |

> Remplacer les XX par tes vrais chiffres. Si tu n'as pas encore mesuré la précision, supprime la ligne plutôt que de laisser un trou.

## Objectif

1. Lire les alertes emploi reçues sur Gmail.
2. Extraire chaque offre : intitulé, entreprise, lieu, contrat, salaire, lien.
3. Pré-filtrer par règles (stage, alternance, zone géographique), puis faire classer le reste par un LLM : *à regarder* ou *à écarter*, avec une courte justification.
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
                                   └→ Gmail : libellé « traité »
```

- **Parseurs** : un par source, chacun traduit le format de son mail vers un format d'offre commun. Ajouter une source = une branche de Switch + un parseur.
- **Pré-filtre** : règles déterministes (contrat, lieu). Il n'écarte que ce qui est certain et laisse les cas douteux au LLM.
- **Dédoublonnage** : les clés des offres déjà présentes dans la Sheet sont relues avant l'appel au LLM, pour ne jamais classer deux fois la même offre.
- **LLM** : `gemma3:4b` via l'API HTTP d'Ollama, sortie JSON imposée par un schéma, température 0.
- **Mails traités** : un libellé Gmail est ajouté pour ne pas relire les mêmes alertes au passage suivant.

## Choix techniques

- **Règles avant le LLM** : un modèle local est lent. Écarter d'abord tout ce qui est certain (≈ 44 % des offres) divise d'autant le temps de traitement, et garde le LLM pour les cas où il apporte vraiment quelque chose.
- **Dédoublonnage avant le LLM, pas après** : même logique, on n'appelle pas le modèle sur une offre déjà connue.
- **Température 0 + schéma JSON** : des réponses reproductibles et toujours lisibles par le nœud suivant, sans parsing fragile.
- **Image n8n figée (2.46.6)** : une mise à jour de n8n ne casse pas le workflow sans prévenir.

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
scripts/             # À DÉCRIRE
workflows/           # export du workflow n8n (à importer dans n8n)
docs/                # captures
DEVLOG.md            # journal de bord, session par session
```

## Lancer le projet

Prérequis : Docker Desktop, Ollama avec le modèle `gemma3:4b` (`ollama pull gemma3:4b`).

```bash
git clone https://github.com/TrackBow/n8n-job-alerts.git
cd n8n-job-alerts
cp .env.example .env   # puis remplir les variables ci-dessous
docker compose up -d
```

n8n est ensuite accessible sur http://localhost:5678 (uniquement depuis la machine locale).

### Variables d'environnement

| Variable | Rôle |
|---|---|
| `À_COMPLÉTER` | à recopier depuis ton `.env.example` |

### Identifiants Google

1. Créer un projet sur Google Cloud Console et activer les API Gmail et Google Sheets.
2. Créer un identifiant OAuth 2.0 (application Web) avec l'URL de redirection fournie par n8n.
3. Renseigner le Client ID et le Client Secret dans les credentials Gmail et Google Sheets de n8n.

### Importer le workflow

Dans n8n : *Workflows → Import from file* → choisir le fichier de `workflows/`.

## Avancement

Projet développé en sessions courtes, détail dans [DEVLOG.md](DEVLOG.md).

- [x] Session 1 : n8n auto-hébergé avec Docker Compose, données persistantes
- [x] Session 2 : connexion Gmail et Google Sheets (OAuth2)
- [x] Session 3 : extraction des offres (3 parseurs, une ligne par offre)
- [x] Session 4 : classement par règles puis LLM local
- [ ] Session 5 : dédoublonnage ✅, planification ✅, libellé Gmail ✅, gestion d'erreurs, optimisation du temps de réponse du LLM
- [ ] Session 6 : CI, mesure de la précision du LLM

## Limites connues

- Configuration pensée pour Windows (Ollama hors conteneur, Docker Desktop + WSL 2).
- Les parseurs dépendent du format HTML des mails : un changement chez LinkedIn, Indeed ou HelloWork peut les casser.
- Les alertes d'expéditeurs inconnus sont ignorées (branche Fallback).
