# Knoflook Idle

A pixel-art idle mining game in a single HTML file. Dig down, hire Workers, smelt and smith gear, fight bosses,
chop wood, fish, farm, and ascend from depth 1500.

Version 0.10.0 (alpha build). What changed in each version: [CHANGELOG.md](CHANGELOG.md).

## Play

- **On any device:** open `index.html` (in the project folder) in a web browser.
- **As an app on your phone:** open the GitHub Pages link of this repository (see below) in Chrome (Android) or
  Safari (iPhone) and choose **Add to Home screen**. It then opens full screen and works offline.

## Make changes

The game is built from the parts in `src/`:

| Part | What it is |
| --- | --- |
| `src/index.html` | the page |
| `src/style.css` | how everything looks |
| `src/body.html` | the page's pieces (play area, menus, windows) |
| `src/js/*.js` | the game code, one file per topic (`00-settings.js` has the numbers to tweak) |
| `src/data.html` | the fonts and sprites |
| `src/app/` | the app's manifest, icons and offline support |

After editing, run:

```
python3 build.py
```

This writes `index.html` in the project folder (the single file; it used to be called `knoflook-idle.html`) and the `app/` folder (the installable version).

## Publishing the app (GitHub Pages)

Once, in this repository on GitHub: **Settings → Pages → Source: GitHub Actions**. After that, every push to
`main` builds the game and puts it online automatically (see `.github/workflows/pages.yml`). The link appears in
**Settings → Pages** and looks like `https://<your-name>.github.io/knoflook-idle/`.

## Online (sign-in, saves online, leaderboards)

Signing in (Google or guest), saves online and the leaderboards use the Firebase project **knoflook-idle**. The game talks to it by itself; the one thing to do by
hand is the database rules: whenever `firebase/firestore.rules` changes, open the Firebase website → **Firestore
Database → Rules**, replace everything with that file's contents and press **Publish**. The players at the lake use the
Realtime Database: whenever `firebase/database.rules.json` changes, do the same under **Realtime Database → Rules**.

## Android APK

`android/make_apk.py` builds an APK. It needs your own signing key, which is never stored in this repository.
