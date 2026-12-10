# EnvSwitcher

Extension Chrome pour basculer entre les environnements (DEV / STAGING / PROD…) de vos plateformes.

## Installation

1. Téléchargez [`env-switcher.zip`](https://github.com/mathiouu/chrome-env-switcher/releases/latest/download/env-switcher.zip).
2. Décompressez-le dans un dossier **permanent** (ex. `~/EnvSwitcher`) : Chrome charge l'extension depuis ce dossier.
3. Ouvrez `chrome://extensions`, activez le **mode développeur**, puis **Charger l'extension non empaquetée** → choisissez le dossier.

## Mise à jour

Quand une nouvelle version sort, une pastille orange `vX.Y.Z` apparaît dans l'en-tête du popup.

1. Décompressez le nouveau zip **par-dessus le même dossier**. Avec le même dossier, Chrome garde le même ID d'extension, donc vos plateformes sont conservées.
   Sur macOS, l'Utilitaire d'archive crée un dossier « … 2 » au lieu d'écraser. Utilisez plutôt le terminal :
   ```sh
   curl -L https://github.com/mathiouu/chrome-env-switcher/releases/latest/download/env-switcher.zip -o /tmp/es.zip && unzip -o /tmp/es.zip -d ~/EnvSwitcher
   ```
2. Cliquez sur **Recharger** dans le popup (ou sur ↻ dans `chrome://extensions`).

## Développement

Node ≥ 22 (`nvm use`), pnpm.

- `pnpm dev` : mode dev avec HMR
- `pnpm build` : build dans `dist/chrome-mv3/`
- `pnpm test`, `pnpm compile`

### Publier une version

1. Bumpez `version` dans `package.json`, puis committez.
2. `git tag vX.Y.Z && git push origin main --tags`

La GitHub Action `release.yml` teste, build et publie la release avec `env-switcher.zip`.
