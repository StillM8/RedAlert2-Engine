# Conservative iOS simulator queue policy

The hosted generic CI, browser CI and final native release requirements are
not substitutes for each other. Several standard hosted Apple-runner jobs
were canceled after about 15 minutes without receiving a runner or starting
a step. That is not a compiler failure and is not a platform pass. The earlier
iOS simulator jobs that actually built successfully remain useful evidence for
their exact checked-out revisions.

The normal generic CI retains its Linux, Android, desktop, browser, release
contract, typecheck, test, determinism and artifact checks. The existing iOS
simulator job and all of its build steps remain. Only an ordinary **beta push**
whose entire preceding-to-current change set is known and consists exclusively
of allowlisted shared simulation/tests/qualification scripts/docs can defer
this native compile. Missing history, a force/new-branch push, empty/uncertain
range, any iOS, shell/import, resource/locale, dependency, version, packaging,
VFS, GUI, workflow or other unclassified path requires the iOS job. Deletion and
rename of a platform path still count. **All PRs, main pushes and explicit
manual qualification runs require iOS.** A deferred job is not a success:
the scope step prints the decision and SHA in the Actions summary.

To request an exact manual beta/RC platform check on the registered workflow,
choose the beta branch and supply the full commit intended to be tested:

```sh
sha=$(git rev-parse beta)
gh workflow run ci.yml --ref beta -f expected_sha="$sha"
```

Use a locally verified current beta revision. The workflow verifies that its
event and checked-out commit match that exact SHA before authorizing
the simulator check. A mismatch is rejected rather than silently testing a
different source. The manual dispatch runs the existing generic qualification
rather than publishing a release. GitHub's
[manual dispatch reference](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflow_dispatch)
requires the workflow file on the default branch; the repository already
has that path on main. The manual event is configured on the candidate beta
workflow. The live dispatch route must be confirmed on a deliberate exact
qualification before relying on it; its CLI syntax and local SHA guard do not
prove hosted availability. No workflow dispatch, new tag, or public release
is triggered by these local policy tests.

Do not promote a release without the required actual platform check and
the independent clean native player qualification. The release and tag
workflows are unchanged.

Local regression: `python3 -B -m unittest discover -s scripts/tests -p test_ci_ios_scope.py -v`.
This includes a real multi-commit git diff with an earlier iOS change and
a rename, conservative path classification, exact manual SHA mismatch,
and unknown history.
