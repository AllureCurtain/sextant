/** Shared SQL predicates use only stable table/column names and bound owner values. */
export const deletionAllowed = `
  (',' || coalesce(role,'') || ',') NOT LIKE '%,admin,%'
  AND NOT EXISTS (SELECT 1 FROM entitlement WHERE user_id="user".id
    AND (credit_debt>0 OR status NOT IN ('free','canceled','incomplete_expired')))
  AND NOT EXISTS (SELECT 1 FROM billing_subscription WHERE user_id="user".id
    AND status NOT IN ('canceled','incomplete_expired'))
  AND NOT EXISTS (SELECT 1 FROM billing_order WHERE user_id="user".id AND status IN ('creating','pending'))
  AND NOT EXISTS (SELECT 1 FROM generation_task WHERE user_id="user".id AND status IN ('queued','running'))
  AND NOT EXISTS (SELECT 1 FROM user_file WHERE user_id="user".id AND status='uploading')`;
