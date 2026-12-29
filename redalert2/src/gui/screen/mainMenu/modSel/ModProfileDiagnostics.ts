import type { PackageProfileIssue } from "@/content/PackageProfile";

const issueKeys: Record<PackageProfileIssue, string> = {
    "invalid-record": "GUI:ModProfileInvalidRecord",
    "unsupported-schema": "GUI:ModProfileUnsupportedSchema",
    "id-mismatch": "GUI:ModProfileIdMismatch",
    "invalid-base": "GUI:ModProfileInvalidBase",
    "invalid-runtime": "GUI:ModProfileInvalidRuntime",
    "conflicting-runtime": "GUI:ModProfileConflictingRuntime",
    "base-mismatch": "GUI:ModProfileBaseMismatch",
    "missing-profile": "GUI:ModProfileMissing",
    "invalid-extensions": "GUI:ModProfileInvalidExtensions",
};

export function packageProfileIssueText(strings: { get(key: string): string }, issue: PackageProfileIssue): string {
    return strings.get(issueKeys[issue]);
}

export function rejectedPackageText(strings: { get(key: string, ...args: any[]): string },
    rejected: { modId: string; issue: PackageProfileIssue }): string {
    return strings.get("GUI:ModProfileRejected", rejected.modId) + "\n\n" + packageProfileIssueText(strings, rejected.issue);
}
