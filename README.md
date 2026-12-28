# alien-light.com

The website of Alien Light. For now, it's one page: the chrome alien head floating above a PC, drawn with three.js. It's built with the help of [Awesome Humans](https://awesome-humans.net) and an [Australian Cattle Dog](https://heelr.dev).

A push to `main` deploys `public/` to Cloudflare, and a pull request gets a preview at its own URL. Both need two repository secrets, `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, and are skipped without them.

## Preview it

```sh
npx wrangler@4.175.0 dev
```

It applies `public/_headers`, as the live site does. A plain file server shows the page without its security policy.

## Change the scene

The numbers worth changing are at the top of `scene/src/scene.js`, and the models are in `scene/models/`. Then rebuild `public/scene.js`, and commit it with your change:

```sh
cd scene
npm ci
npm run build
```

`public/scene-still.webp` shows while the scene loads, and stays for anyone without JavaScript or 3D graphics. If the scene's look changes, replace it with a 900 by 1500 picture of the scene at `?t=0`.

## Licence

[GPL-3.0-or-later](LICENSE). `public/scene.js` includes three.js, which is under the MIT licence.
