// Keep the status shared by movement/repair code independent of the concrete Building class.
export enum BuildStatus {
    BuildUp = 0,
    Ready = 1,
    BuildDown = 2
}
