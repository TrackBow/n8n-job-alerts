# DEVLOG — Tri automatique des alertes emploi avec n8n

Journal de bord : ce que j'ai fait, ce qui a cassé, ce que j'ai appris.
Une entrée par session, écrite à chaud (5 minutes suffisent).

---

## Session 1 — Docker Desktop + n8n en local (AAAA-MM-JJ)

**Objectif :** faire tourner n8n dans un conteneur, avec des données qui survivent à un redémarrage.

**Fait :**
- [ ] Docker Desktop installé (backend WSL 2), `docker --version` et `docker compose version` OK
- [ ] `docker run hello-world` OK
- [ ] `.env` créé à partir de `.env.example`, clé de chiffrement générée
- [ ] `docker compose up -d` → n8n accessible sur http://localhost:5678
- [ ] Compte propriétaire créé
- [ ] Test de persistance : workflow créé → `docker compose down` → `up -d` → workflow toujours là

**Problèmes rencontrés / solutions :**
-

**Ce que j'ai compris :**
- Image vs conteneur :
- Volume nommé vs bind mount :
- Pourquoi figer la version :

**Temps passé :**
