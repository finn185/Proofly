/**
 * Version worker stub.
 * Standalone background version observation is disabled since Bolt/client database is used without service_role keys.
 */
export function startVersionWorker() {
  return {
    close() {},
  };
}
