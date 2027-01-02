# Agent instructions

This repository is alien-light.com, which is two pages for now: the home page and `/voxel-case`. [README.md](README.md) says how to preview and rebuild it.

## Rules

- **`public/` is what goes live.** Never edit `public/scene.js` or `public/voxel-case.js` by hand. Change `scene/`, rebuild, and commit both the source and the built script.
- **No third-party requests and no analytics.** Serve everything from this site. Say why in the pull request if you loosen the policy in `public/_headers`.
- **Each page works without its scene.** The picture has to stay when JavaScript or 3D graphics aren't available. Check that, a phone size, and a desktop size.
- **The home page is a plain page first.** `scene.js` turns it into the alien on a full screen, and each section of `public/index.html` into a page in a box over it. New words go in a section, and read well both ways.
- **Movement can be paused,** with the Pause button on the home page, which covers the alien and the voxel case, and with the case's own button, or Space while it has focus. It starts paused for anyone whose system asks for reduced motion.
- **Name a YAML file `.yaml`,** never `.yml`, unless a tool accepts only `.yml`.
- **Pin every action to a commit,** and give each job only the permissions it needs.

## Pull requests

- **Never push to `main`.** Work on a branch in its own worktree, and open a pull request.
- **Branch:** name it after its commit's Conventional Commits type, then a slash and a short kebab-case slug, such as `feat/slower-scene`. A worktree that `heelr run start --worktree` makes keeps the run's name, which can't hold a slash. Settle the name before you open the pull request, because renaming the branch of an open one closes it.
- **Title:** follow [Conventional Commits](https://www.conventionalcommits.org), in lowercase, such as `feat: slow the scene down`.
- **Description:** use two sections, `## What changed` and `## Why`. End the first with the checks you ran and what came of them. Keep it under about 200 words, without tables, checkboxes, or inline links, because it becomes the commit message. End with a `Closes: #<number>` or `Refs: #<number>` line for each related issue.
- **Attribution:** leave agent attribution out of commits, titles, and descriptions. End each comment an agent posts with a line that names the harness and model.
- **Reviews:** Greptile reviews each pull request once, when it opens. For another, comment `@greptileai review`, `@coderabbitai review`, or mention `@claude`. Reviews are advisory: fix each finding, or reply with the reason you didn't.
- **Merging:** the maintainer merges, which puts the change live.

Write everything in Australian English, in short, plain sentences.
