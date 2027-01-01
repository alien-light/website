# alien-light.com

The website of Alien Light. It's two pages. The home page is the chrome alien head covered in glyphs, with the menu floating around it, drawn with WebGL. Choosing an item opens its panel beside the alien, at its own address, such as `/#roadmap`. Without the script, the same words run down a plain page. At `/voxel-case`, three.js draws a see-through case of 3,420 small lights. It's built with the help of [Awesome Humans](https://awesome-humans.net) and an [Australian Cattle Dog](https://heelr.dev).

A push to `main` deploys `public/` to Cloudflare, and a pull request gets a preview at its own URL. Both need two repository secrets, `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, and are skipped without them.

## Preview it

```sh
npx wrangler@4.177.0 dev
```

It applies `public/_headers`, as the live site does. A plain file server shows the pages without their security policy.

## Change a scene

The home page's scene starts in `scene/src/scene.js`, and its parts are in `scene/src/home/`:

- `alien.js` and the `.glsl` files draw the field and the head through the same glyphs.
- `menu.js` is the menu: three items a side on a wide screen, a ring that turns with a swipe on a phone, and a list when opened with Menu. `almond.js` is the shape of an item.
- `panels.js` opens the section of `public/index.html` that the address names. `escape.js` decides what one press of Escape undoes.
- `blink.js` is the blink, `demo.js` is the load that rises and falls, and `glyphs.js` and `colour.js` hold the script and the colours.

Its head and reflections are `scene/models/head.bin` and `scene/models/studio.webp`, which `scene/pack.py` makes from `alien.glb` and `studio.hdr`. The voxel case is `scene/src/voxel-case.js`, and what its lights show is in `scene/src/shows.js`. The numbers worth changing are at the top of each file, and the models are in `scene/models/`. Then rebuild `public/scene.js` and `public/voxel-case.js`, and commit them with your change:

```sh
cd scene
npm ci
npm run build
```

A still picture shows while a scene loads, and stays for anyone without JavaScript or 3D graphics. If a scene's look changes, replace its picture with a new one. `public/scene-still.webp` is the head at `/?t=2`, which holds one moment with no menu: on a 1440 by 900 screen, it's the 870-pixel square whose centre is 720 across and 441 down. `public/voxel-case-still.webp` is 930 by 1200, at `/voxel-case?t=0`, and the Voxel case panel shows it too.

## Licence

[GPL-3.0-or-later](LICENSE). `public/voxel-case.js` includes three.js, which is under the MIT licence. `public/martian-mono.woff2` is a smaller cut of Martian Mono, under the [SIL Open Font License](public/martian-mono-licence.txt).
