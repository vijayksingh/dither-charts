# Releases

A `vX.Y.Z` tag on main publishes that version of `@unlocalhosted/dither-charts` to npm from GitHub. Nobody logs in to npm for it, and no token is stored.

## Each release

1. Add the version to `CHANGELOG.md`, run `npm version X.Y.Z --no-git-tag-version`, and push both to main.
2. Start **CI** by hand on main (`gh workflow run ci.yml`) and wait for it to pass. A tag can't be moved after its version is on npm.
3. Tag that commit: `git tag -a vX.Y.Z -m 'Release vX.Y.Z'`, then `git push origin vX.Y.Z`.
4. Follow it with `gh run watch`. The workflow repeats the checks, publishes, waits for npm to list the version, installs it in an empty project and draws a chart with it.

If a job fails for a reason outside the code, use `gh run rerun <run-id> --failed`. A version that is already on npm is accepted only when it is the same file. If the code has to change, release a new version.

After a release, update the charts in the [dithered.dev repository](https://github.com/vijayksingh/dither-icons): its docs read their prop tables from the published package.

## Once, before the first release from GitHub

npm has to be told to trust `release.yml`. The owner does this on npmjs.com: the package, **Settings**, **Trusted publishing**, **GitHub Actions**, with owner `vijayksingh`, repository `dither-charts`, workflow filename `release.yml`, no environment, and direct `npm publish` allowed.

Do it on the day of the release. npm drops a new configuration that hasn't published anything within two days. After its first publish it stays.

0.1.0 was published by hand, because a package has to exist before npm lets anyone set this up.
