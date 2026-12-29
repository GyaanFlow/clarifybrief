// The people on the Team page. `area` is what each person is responsible for, from our Round 1 plan.
// Add a link only when that person has published it or agreed to it.
export interface Member { name: string; role: string; area: string; about?: string; leader?: boolean; links?: { label: string; url: string }[] }

export const TEAM: Member[] = [
  {
    name: "Akram Saifi", role: "ML and research", leader: true,
    area: "The lists of vague words and missing subjects, the ranking of questions, the test requests and measuring the AI",
  },
  {
    name: "Gaurav Tomar", role: "Backend and ML", about: "Data Science student at IIT Madras",
    area: "The FastAPI service, the Claude prompts, the rules that check every quote, and the backend of the Builder Test and Reply Loop",
    links: [
      { label: "GitHub", url: "https://github.com/GyaanFlow" },
      { label: "LinkedIn", url: "https://www.linkedin.com/in/gaurav-tomar-630b2a316" },
    ],
  },
  {
    name: "Riyanshi Tomar", role: "Frontend and documentation",
    area: "The Paste, Review and Brief screens, the checklist, the copy buttons, the README and the guides",
  },
  {
    name: "Vineet Kamal", role: "Design and testing",
    area: "The design of the screens, accessibility, browser tests and test sessions with users",
  },
];
