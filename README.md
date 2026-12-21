# EnvSwitcher

Extension Chrome pour basculer entre les environnements (DEV / STAGING / PROD…) de vos plateformes.

## Installation

1. Téléchargez [`env-switcher.zip`](https://github.com/mathiouu/chrome-env-switcher/releases/latest/download/env-switcher.zip).
2. Décompressez-le dans un dossier **permanent** (ex. `~/EnvSwitcher`) : Chrome charge l'extension depuis ce dossier.
3. Ouvrez `chrome://extensions`, activez le **mode développeur**, puis **Charger l'extension non empaquetée** → choisissez le dossier.

## Utilisation

`Alt+Shift+E` (⌥⇧E sur Mac) ouvre le popup, modifiable dans `chrome://extensions/shortcuts`. Tapez une partie du nom de la plateforme et de l'environnement (ex. « air prod »), puis **Entrée** ; **↑↓** pour choisir un autre résultat, **⌘/Ctrl+Entrée** pour un nouvel onglet.

## Mise à jour

Quand une nouvelle version sort, un bandeau orange « Mise à jour disponible » apparaît dans le popup.

- **Première fois :** le bouton **Mettre à jour** ouvre les paramètres. Cliquez sur **Mettre à jour vers vX.Y.Z**, puis choisissez le dossier de l'extension, celui indiqué dans `chrome://extensions` (« Charger depuis »). Chrome demande l'accès en écriture : choisissez **Autoriser à chaque visite** pour ne plus le voir. L'extension se met à jour et redémarre.
- **Ensuite :** un seul clic sur **Mettre à jour** dans le popup suffit. Si Chrome a oublié l'autorisation, le bouton renvoie vers les paramètres pour la redonner.

La configuration est conservée : le dossier ne change pas, donc l'ID de l'extension non plus.

<details>
<summary>Mise à jour manuelle</summary>

Décompressez le nouveau zip **par-dessus le dossier de l'extension**, celui indiqué dans `chrome://extensions` (« Charger depuis »), puis cliquez sur ↻. Sur macOS, l'Utilitaire d'archive crée un dossier « … 2 » au lieu d'écraser : passez plutôt par le terminal, en remplaçant le chemin par le vôtre :

```sh
DIR="/chemin/indiqué/dans/chrome-extensions"
curl -L https://github.com/mathiouu/chrome-env-switcher/releases/latest/download/env-switcher.zip -o /tmp/es.zip && unzip -o /tmp/es.zip -d "$DIR"
```
</details>

## Développement

Node ≥ 22 (`nvm use`), pnpm.

- `pnpm dev` : mode dev avec HMR
- `pnpm build` : build dans `dist/chrome-mv3/`
- `pnpm test`, `pnpm compile`

Les builds locaux s'appellent « EnvSwitcher (DEV) » et ne proposent jamais de mise à jour : on les met à jour avec `git pull && pnpm build`.

### Publier une version

1. Bumpez `version` dans `package.json`, puis committez avec le message `chore(release): X.Y.Z`.
2. `git tag vX.Y.Z && git push origin main --tags`

La GitHub Action `release.yml` teste, build et publie la release avec `env-switcher.zip`.
