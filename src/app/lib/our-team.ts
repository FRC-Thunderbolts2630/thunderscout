/** Our team number (2630). Read from env on the server; the client gets it from /api/auth/me and the bundle. */
export const OUR_TEAM = Number(process.env.OUR_TEAM ?? process.env.NEXT_PUBLIC_OUR_TEAM ?? 2630);

export const isOurTeam = (team: number | null | undefined, ourTeam = OUR_TEAM) => team === ourTeam;
