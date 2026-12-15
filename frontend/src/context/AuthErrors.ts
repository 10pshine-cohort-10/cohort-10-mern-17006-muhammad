export class AccountCreatedButSignInFailedError extends Error {
  constructor() {
    super("Account created, but automatic sign-in failed. Please sign in.");
    this.name = "AccountCreatedButSignInFailedError";
  }
}
