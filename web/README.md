# Web release source
The two directories represent the independently hosted public portfolio and restricted work workspace. Public builds must never include private files. Review and merge this PR before publishing. From a clean checkout of the approved main commit, run:
```sh
python web/release_manifest.py --edition public --commit <approved-sha> --output /tmp/public-release
python web/release_manifest.py --edition private --commit <approved-sha> --output /tmp/private-release
```
Copy only the edition's project directory (and product shared stylesheet if applicable) to the matching Sites checkout, preserving other products. Verify hashes against the release manifest. Publish through Sites, verify owner-only access for the private workspace and anonymous access for public demo, then verify every correction. The Sites hosting checkout is separate: this script generates a reproducible payload; it does not claim to implement automatic publishing.

## Automatic Sites releases
The GitHub merge-only webhook reconciles the Sites against approved `main`
commits. It reads `web/release-files.json` and every listed blob from the same
immutable commit, checks the SHA-256 and length, and deploys the public and
private editions separately using Sites' supported source/publish workflow.
Never use a pull-request branch or a browser-side GitHub token. The private site
must remain owner-only. A failed validation leaves the last verified deployment
in place and alerts the owner. Each deployment records its source commit.
For every web change, run:
```sh
python web/release_files.py
python web/release_files.py --check
```
Include the updated inventory in the same PR; no deployment from an unmerged PR.
