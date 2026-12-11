# Security Suspension and Administrative Recovery

## Suspension
- Require authenticated administrator authorization.
- Require an existing security review.
- Require documented administrative reason.
- Restrict suspension to warga and security accounts.
- Set account status to ditangguhkan.
- Revoke existing sessions.
- Invalidate outstanding OTP challenges and reset tickets.
- Record the administrative action in audit logs.
- Perform all changes atomically.

## Recovery
- Require identity verification and administrator approval.
- Reuse the existing admin password reset mechanism.
- Clear security suspension and lockout state.
- Require OTP activation before normal access.
- Record the recovery action in audit logs.
- Prevent ordinary status changes from bypassing recovery.

## Acceptance Criteria
- Unauthorized suspension and recovery are rejected.
- Suspended accounts cannot authenticate.
- Existing sessions are revoked after suspension.
- Ordinary password reset cannot remove suspension.
- Recovered accounts require OTP activation.
- Security audit records are retained.
- Concurrent authentication is handled safely.

## Deployment
Isolated QA only until all acceptance tests pass.
