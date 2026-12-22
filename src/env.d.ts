interface Env {
  ASSETS: Fetcher;
  TOWN: DurableObjectNamespace<import('./town.ts').Town>;
  PRETEND_STRIPE: DurableObjectNamespace<import('./pretend.ts').PretendStripe>;
  /** '1' turns on the test desk, the test clock and the sample town. */
  TEST_DESK?: string;
  STRIPE_SECRET_KEY?: string;
}
