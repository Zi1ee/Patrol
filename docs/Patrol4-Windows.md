# Patrol 4 Windows packaging and migration

## Player upgrade

The Windows game still uses the Patrol 3 local account/profile identity. Close the old game, open the new one under the same Windows account, and sign in with the same game credentials. Do not alternate between old and new installations against the same profile after 4.0 has migrated the database. Keep the pre-upgrade backup until you have verified your progress. Windows PC accounts are local; another Windows user or computer starts a separate profile.

- **Choose-folder setup:** the first installed copy can use a new directory on a local D: or E: drive. An existing installation created by this installer family stays in its recorded directory. Replacing a verified legacy shortcut is optional. You can cancel, retain the verified prior installer-owned directory, or request verified cleanup after installation succeeds; the setup never deletes a manually downloaded ZIP, EXE, or extracted game.
- **Portable EXE:** download and run the one file. It needs no setup, creates no desktop shortcut, and does not manage old copies. Each launch extracts to a unique private working directory.
- **ZIP fallback:** extract to a new folder and open the included Patrol 3.exe. The internal filename, appId and profile path are intentionally unchanged.

Unsigned Windows builds may produce a security warning. These assets support manual download and installation only. Java is bundled; the game needs Edge or Chrome. The already shipped Preview 4/5 checks only its 3.x preview channel; for the one-time transition, open the official release list in Settings or navigate to the project Releases page and select the 4.0 stable release. Do not expect the old binary to show an automatic 4.0 offer. 4.x checks match only their own major and channel and ignore the manual setup EXE as an automatic installation target.

## Reproduce verified candidates on Windows

Use an isolated, clean checkout of the exact commit, JDK (source target 17), Maven, Node with the locked project dependencies and the locked electron-builder 26.18.0 desktop dependencies. Supply the original published Windows Preview 5 ZIP, not an arbitrary directory: the build verifies its known SHA-256 and reuses its original Java, Electron, Playwright, Semver and license notices. Choose a new absolute output directory (not a user/game data folder).

~~~powershell
pwsh -NoProfile -File scripts/build-windows4.ps1 -VerifiedPreviewZip 'E:\archives\Patrol-3.0.0-preview.5-windows-x64.zip' -Destination 'E:\artifacts\Patrol4-candidate' -BuilderDirectory 'E:\tools\desktop\node_modules' -Commit '<full 40-character HEAD>'
~~~

The build runs Maven verification, checks byte-for-byte identity of the rendered HTML in the JAR and the independent replay bundle, and comes from the same frozen program payload in all formats. Only upload the three artifacts and their optional SHA-256 files from release/ after tests pass, never workspace/, build/, screenshots with real accounts, personal saves, or temporary fixtures. Do not add a production updater manifest or rename the manual installer to the name reserved for signed upgrades. provenance.json records the exact source commit and the HTML and runtime digests.

## Isolated launch/upgrade smoke test

Use -Interim instead of -Commit/-BuilderDirectory; interim output directory name must contain NOT-FOR-RELEASE and the test-only installer supports only explicit fixture mode. This mode never creates publishable release artifacts. Copy the verified Preview 5 **test-only** installer (not the published setup) to build/test-preview5.exe inside that interim output, and use the setup4-migration.cjs copied there by the build. The formal packaging run also writes this test-only pair under its scratch output so you can verify the exact release ZIP. Next run the copied script with PATROL_SETUP_TEST_ROOT set to that exact directory on E:\, and NODE_PATH set to this checkout's locked node_modules. The script creates its own Fixture-* directory, launches the application with a hidden fixture profile, tests the running-game refusal, the owned upgrade and cleanup, and confirms that the original synthetic H2 bytes are backed up exactly before startup plus that account/progress still loads after reopening. Keep the public v3 assets unchanged.


For a portable smoke test, pass the locked BuilderDirectory together with Interim, then set PATROL_TEST_EXE to workspace/Patrol-3/Patrol 3.exe, PATROL_TEST_PORTABLE to the corresponding EXE in portable-NOT-FOR-RELEASE, and PATROL_PORTABLE_TEST_DIR to an independent scratch directory. Run node tests/portable4-smoke.cjs. It verifies real expansion into distinct private temporary directories, exact extracted files, duplicate-launch refusal, same local login/preferences, and cleanup after exit. Keep the install fixture root short (for example E:\P4-TEST-NOT-FOR-RELEASE) for legacy Windows path limits.
