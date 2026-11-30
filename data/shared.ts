/** The five cities Milan started with; the home-page search offers these first. */
export const CITIES = ["Seattle", "Bellevue", "Redmond", "Sammamish", "Kirkland"] as const;
export type City = (typeof CITIES)[number];
