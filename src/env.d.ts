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
}
