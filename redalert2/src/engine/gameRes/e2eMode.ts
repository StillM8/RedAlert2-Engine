/** Test-only capability, defined false by every normal and production build. */
export function isE2eQualificationEnabled(): boolean {
    return typeof __RA2_E2E_ENABLED__ !== "undefined" && __RA2_E2E_ENABLED__;
}
