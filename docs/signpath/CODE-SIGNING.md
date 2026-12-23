# Code signing policy

**Draft for review · No application submitted. No Foundation approval, certificate or service is in use.** The Windows 0.2.1 build 26 review EXE is unsigned. The three Microsoft DLLs retain their upstream signatures. macOS ad hoc signing and the manager's signed update notice are separate processes. None of them provides a Windows publisher signature for the manager.

[Privacy and removal](PRIVACY.md) · [Review packet](README.ko.md) · [Build verification](VERIFICATION.ko.md) · [Foundation conditions](https://signpath.org/terms)

## Scope and publication

The proposed scope is the single x64 Windows GUI executable built from this project's public source in [the project repository](https://github.com/arcadiatripper/tripper-plugin-manager). The maintainers must control the repository, source, build scripts and release process. Only the manager EXE may be submitted after eligibility is confirmed. Do not sign any upstream DLL, WebView2 runtime, downloaded plug-in, flipper package, installer, test tool, arbitrary user file or macOS artifact under this policy.

Before requesting service, identify the actual team and publish the policy link as **Code signing policy** on both language versions of the home, download and release pages. Link the privacy and removal instructions there too. Describe the features, system changes, dependencies and current signing status accurately.

**Activation checklist for the maintainer.** Only once the Foundation has expressly confirmed service, replace the draft status with the exact provider and certificate attribution required by the [current terms](https://signpath.org/terms), linking [SignPath.io](https://about.signpath.io) and [SignPath Foundation](https://signpath.org). List the first covered release and label historical unsigned releases accurately. Never claim that a signature removes all Windows warnings, certifies plug-ins or guarantees safety.

## Team and access

| Role | Public member or team | Responsibility before any signing request |
| --- | --- | --- |
| Trusted authors / committers | Pending owner confirmation | Maintain the project, including code, dependencies, build scripts and workflow permissions. |
| Reviewers | Pending owner confirmation | Review all changes from people without trusted commit access, including contributions to tooling, generated files and configuration. Record the review against the commit. |
| Approvers | Pending explicit designation by the team | Review the exact source, workflow, artifact, tests and requested scope. A trusted person must manually approve **each** signing request, including a repeat. |
| Release and incident contact | Pending public contact | Verify the signed file and distribution, coordinate fixes and respond to reports. |

These entries confer no permissions. Replace every pending value with consented names or public team links. Record overlapping roles accurately and prefer independent review. The owner must confirm authority and any staffing conditions with the Foundation.

- [ ] Require and confirm MFA for **every** member on GitHub and, once enrolled, SignPath. Record reviewer, date, scope and result privately. Never collect or commit recovery codes, authentication factors, tokens or private keys.
- [ ] Grant only necessary permissions. Review repository and service access before each release and when membership changes. Remove departed members promptly. Keep recovery procedures with the operator.
- [ ] Protect trusted branches and release tags, require review of untrusted changes and inspect every change to workflows, package sources, tests, signing configuration and generated inputs. Prevent untrusted jobs from accessing credentials. Check that the public revision contains all build inputs or documented, pinned dependencies.
- [ ] Configure the trusted build policy only after approval. Require verified GitHub-hosted origin for all upstream jobs, a reviewed repository, workflow and ref, one authorized executable, restricted product attributes and manual approval. Do not approve a locally rebuilt replacement, an arbitrary upload or a job that merely claims its origin.

## Release record

Complete this checklist for each request. Keep internal audit data private and publish only appropriate provenance. A successful build, tag, merge or previous approval never signs or authorizes a release on its own.

| Field | Evidence required |
| --- | --- |
| Source | Public commit, tree, reviewed ref and workflow SHA, change approvals, original build scripts and dependency hashes |
| Build | Successful GitHub Actions run, attempt and job URLs, hosted runner record, artifact ID, archive digest and EXE SHA-256 and byte count |
| Product | `tripper plugin manager`, Windows x64, exact expected EXE name, product and file versions matching this build |
| Checks | Rights and notices, consent and removal tests, PE/resource review, download and scan results, update, cancellation and rollback tests |
| Human decision | Request identifier, approver identity, UTC time and explicit decision with reasons. Reject if inputs, scope, origin or reviews are missing or changed. |
| Returned EXE | Independent approved signer certificate SHA-256, trust and timestamp checks, matching contents, **new** signed EXE length and SHA-256, runtime retest |
| Publication | Separate release approval, release URL, final Mac ZIP and Windows hashes, public download comparison, independent approval for the update notice |

If the build changes, restart review. If a complaint or unexpected file arrives, suspend requests and distribution of the affected file, preserve relevant evidence privately, investigate with the Foundation and coordinate revocation or correction as appropriate. Communicate affected versions and verified recovery instructions. The Foundation can suspend service or revoke certificates. Resume only after the cause and remedy have been reviewed.
