export class AccountCreatedButSignInFailedError extends Error {
  constructor() {
    super("Account created, but automatic sign-in failed. Please sign in.");
    this.name = "AccountCreatedButSignInFailedError";
  }
}

export class SessionChangedError extends Error {
  constructor() {
    super("Your session changed in another tab. Please reload before continuing.");
    this.name = "SessionChangedError";
  }
}
