import { capabilities } from "../packages/site-config/src/capabilities.ts";
export { capabilities };
export {
  presetCapabilities,
  presetNames,
  requiredResources,
} from "../packages/site-config/src/capability-schema.ts";
export function validateProfileCapabilities(profile) {
  // Account email, recovery and cursor progress are core backend services.
  if (!profile.resources.files || !profile.resources.jobs || !profile.resources.kv)
    throw new Error(
      "Authentication mail and recovery require R2, Queues and KV; disabling user uploads does not disable the outbox",
    );
  if (profile.services.payments && !capabilities.billing)
    throw new Error("Payments are disabled in public capabilities");
  if (profile.resources.ai && !capabilities.ai)
    throw new Error("AI is disabled in public capabilities");
}

export function validateRuntimeBindings(config) {
  if (
    !config.r2_buckets?.some((row) => row.binding === "BUCKET") ||
    !config.kv_namespaces?.some((row) => row.binding === "KV") ||
    !config.queues?.producers?.some((row) => row.binding === "JOBS")
  )
    throw new Error("Core account mail and recovery require BUCKET, KV and JOBS bindings");
  if (!capabilities.ai && config.ai)
    throw new Error("Remove the AI binding when the AI capability is disabled");
}
