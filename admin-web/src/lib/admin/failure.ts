import "server-only";

export class AdminFailure extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export function sessionRequired(): never {
  throw new AdminFailure(401, "session_required", "Sign in again to continue.");
}

export function administratorRequired(): never {
  throw new AdminFailure(
    403,
    "administrator_required",
    "An active administrator account is required.",
  );
}

export function invalidCredentials(): never {
  throw new AdminFailure(
    401,
    "invalid_credentials",
    "Check your email address and password.",
  );
}
