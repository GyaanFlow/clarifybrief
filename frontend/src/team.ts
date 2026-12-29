// The people on the Team page. Add a role or a link here only when that person has agreed to it.
export interface Member { name: string; role?: string; leader?: boolean; link?: { label: string; url: string } }

export const TEAM: Member[] = [
  { name: "Akram Saifi", role: "ML and research", leader: true },
  { name: "Gaurav Tomar", role: "Backend and ML", link: { label: "GitHub", url: "https://github.com/GyaanFlow" } },
  { name: "Riyanshi Tomar", role: "Frontend and documentation" },
  { name: "Vineet Kamal" },
];
