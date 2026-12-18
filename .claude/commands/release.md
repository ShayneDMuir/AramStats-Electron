Release a new version. Argument should be the version number (e.g. "1.0.5") or bump type ("patch", "minor", "major").

Releases are built and published by GitHub Actions (`.github/workflows/release.yml`) when a `v*` tag is pushed. It builds the Windows installer on a Windows runner and attaches the installer, blockmap and `latest.yml` (needed for auto-update) to a GitHub release. Nothing is built locally.

Steps:

1. **Determine version**: If $ARGUMENTS is "patch", "minor", or "major", calculate the next version from the current version in package.json. Otherwise use $ARGUMENTS as the literal version string.

2. **Check the tag is free**: `git fetch --tags` and stop if tag `v{version}` already exists.

3. **Bump version** (skip if package.json is already at that version): update `version` in both package.json and package-lock.json.

4. **Changelog**: Run `git log` since the last tag to see what changed. Make sure `CHANGELOG` in main.js has a `'{version}'` entry with short, user-facing bullet points (it feeds both the in-app popup and the GitHub release notes). Preview with `node scripts/release-notes.js {version}`.

5. **Commit and push**: If anything changed, commit with message `v{version}: {summary of changes}` and push to origin master.

6. **Start the release**: `git tag v{version}` on that commit and `git push origin v{version}`. If tags can't be pushed from here, the user can instead click Actions → Release → Run workflow on GitHub, which creates the tag itself.

7. **Watch**: Check the workflow run (Actions tab, or `gh api repos/ShayneDMuir/AramStats-Electron/actions/runs?event=push&per_page=5`). It takes a few minutes. If it fails, read the job log, fix the problem, delete the tag locally and on origin, and tag again.

8. **Verify**: Confirm the release `v{version}` exists with `ARAM-Stats-Setup-{version}.exe`, its `.blockmap`, and `latest.yml` attached, then report the release URL to the user.
