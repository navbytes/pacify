import { createBackgroundWorker } from './worker'

// Register all MV3 event listeners synchronously at top-level before any async
// work so Chrome delivers the event that woke this service worker.
const worker = createBackgroundWorker()
worker.registerListeners()

// Reconcile badge, quick-action state, and refresh alarms without mutating
// Chrome's persisted proxy settings or reloading active tabs on routine wakes.
void worker.onWake()
