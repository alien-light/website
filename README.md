# alien-light.com

The website of Alien Light. For now, it's two pages, drawn with three.js: the chrome alien head floating above a PC, and at `/voxel-case`, a see-through case of 3,420 small lights. It's built with the help of [Awesome Humans](https://awesome-humans.net) and an [Australian Cattle Dog](https://heelr.dev).

A push to `main` deploys `public/` to Cloudflare, and a pull request gets a preview at its own URL. Both need two repository secrets, `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, and are skipped without them.

## Preview it

```sh
npx wrangler@4.175.0 dev
```

It applies `public/_headers`, as the live site does. A plain file server shows the pages without their security policy.

## Change a scene

The home page's scene is `scene/src/scene.js`. The voxel case is `scene/src/voxel-case.js`, and what its lights show is in `scene/src/shows.js`. The numbers worth changing are at the top of each scene, and the models are in `scene/models/`. Then rebuild `public/scene.js` and `public/voxel-case.js`, and commit them with your change:

```sh
cd scene
npm ci
npm run build
```

A still picture shows while a scene loads, and stays for anyone without JavaScript or 3D graphics. If a scene's look changes, replace its picture with a new one at `?t=0`: `public/scene-still.webp` is 900 by 1500, and `public/voxel-case-still.webp` is 930 by 1200.

## Licence

[GPL-3.0-or-later](LICENSE). `public/scene.js` and `public/voxel-case.js` include three.js, which is under the MIT licence.
