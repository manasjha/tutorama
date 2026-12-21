/** Public display copy aligned with the PRD 4.4 checkout migration. Live quotes and eligibility are server-owned. */
export const publicPrice = { introductory: "₹199", regular: "₹499", minutes: 50 } as const;
export const publicContact = { phone: "+919650120598", email: "info@tutorama.in" } as const;

export type LandingPrice = { introductory: string; regular: string; minutes: number };
