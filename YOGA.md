# Yoga branch

`origin` is `areeh/rethink`, a GitHub fork of `anszom/rethink`. Keep `master` an unmodified
upstream mirror. Keep the AC behavior changes and Yoga publishing changes in separate
commits on `yoga` so the driver fix can be reviewed or proposed upstream independently.

To review the fork and update it:

```sh
git fetch upstream
git log --oneline upstream/master..yoga
git diff upstream/master...yoga
git switch master
git merge --ff-only upstream/master
git push origin master
git switch yoga
git merge upstream/master
```

After updating, keep the test that replays the captured Office Cool-start packet, the
state-transition matrix, and the mutation check. The matrix covers direct writes,
mode transitions, and duplicate reports with and without replay filters. Run the
mutation check (`node scripts/yoga-mutation-check.mjs`) after `npm ci`; it must reject
each deliberately broken behavior via a test assertion, not a loader error.

CI runs the upstream checks plus the mutation check on Yoga changes. A successful
`yoga` build publishes `ghcr.io/areeh/rethink:sha-<commit>` for `linux/amd64`.
The package needs to be public for the Yoga to pull it without registry credentials.
Deploy by manifest digest in the NixOS config, not by tag. Keep the previous digest
for rollback and verify the physical Office AC after each relevant behavior change:
from Off, one Cool start write, zero Jet/Energy Saving follow-up writes when both
are Off, and fresh device reports confirming the result.
