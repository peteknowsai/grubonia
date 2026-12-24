interface Env {
  ASSETS: Fetcher;
  TOWN: DurableObjectNamespace<import('./town.ts').Town>;
  PRETEND_STRIPE: DurableObjectNamespace<import('./pretend.ts').PretendStripe>;
  /** '1' turns on the test desk, the test clock and the sample town. */
  TEST_DESK?: string;
  STRIPE_SECRET_KEY?: string;
  /** Only on the private online copy (src/private.ts). */
  ACCESS_ISSUER?: string;
  ACCESS_AUD?: string;
  OWNER_EMAIL?: string;
  /** '1' makes this the real town (src/accounts.ts): real emails, no sample people, no test desk, no orders. */
  REAL_TOWN?: string;
  CONVEX_URL?: string;
  /** Shared with Convex. A secret, 32 characters or more. */
  AUTH_SECRET?: string;
  RESEND_API_KEY?: string;
  MAIL_FROM?: string;
  /** '1' shows codes on the screen instead of emailing them. Only works on this Mac. */
  SHOW_CODES?: string;
}
