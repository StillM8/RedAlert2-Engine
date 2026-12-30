export class ReplayStorageError extends Error {
}

// Raised only when Keep/Rename needs reconciliation rather than an ordinary
// failed save. The fixed text is safe for a user-facing fallback; storage
// paths and underlying exception details remain in cause.
export class ReplayKeepRecoveryError extends ReplayStorageError {
    constructor(readonly outcome: "rollback-uncertain" | "saved-cleanup-uncertain", cause: Error) {
        super(outcome === "rollback-uncertain"
            ? "The original replay file was kept, but the rename could not be fully rolled back and the replay index could not be verified. Do not refresh or reopen the replay list until recovery."
            : "The replay was saved under its new name, but removal of the old copy could not be confirmed. Check the replay list.",
            { cause });
    }
}

// A new save could not be fully reconciled. This message is safe for the
// manual save notification; underlying provider details stay in cause.
export class ReplaySaveRecoveryError extends ReplayStorageError {
    constructor(cause: Error) {
        super("The new save could not be confirmed. Existing recording files were kept, but the replay index could not be verified. Do not refresh or reopen the replay list until recovery.", { cause });
    }
}
