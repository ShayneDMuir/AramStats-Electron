Release a new version. Argument should be the version number (e.g. "1.0.5") or bump type ("patch", "minor", "major").

Steps:

1. **Kill zombie processes**: Run `taskkill //F //IM "ARAM Stats.exe"` and `taskkill //F //IM electron.exe` to prevent file locks. Ignore errors if none are running.

2. **Determine version**: If $ARGUMENTS is "patch", "minor", or "major", calculate the next version from the current version in package.json. Otherwise use $ARGUMENTS as the literal version string.

3. **Bump version**: Update `version` in both package.json and package-lock.json to the new version.

4. **Review changes**: Run `git log` since the last tag to summarize what changed. Write a concise changelog.

5. **Commit**: Stage all modified files and commit with message: `v{version}: {summary of changes}`

6. **Push**: Push to origin master.

7. **Create GitHub release**: Use `gh release create v{version}` with a body that includes:
   - ## What's New section with bullet points
   - ## Install section
   - Note about auto-update for existing users

8. **Build installer**: Run `npm run build:installer` (NOT `npm run publish` — we upload manually).

9. **Upload artifacts**: Run `gh release upload v{version}` with the installer exe and blockmap from the `dist/` folder.

10. **Verify**: Run `gh release view v{version}` to confirm the release is live with assets attached.

11. Report the release URL to the user.
