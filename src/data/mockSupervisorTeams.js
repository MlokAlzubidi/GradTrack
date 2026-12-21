import { DEMO_MODE_ENABLED } from "../config/demoMode.js";

// Temporary UI-only team records shared by the directory and details page.
// هاي فرق الديمو؛ مخليينها بالكود بس مش ظاهرة وإحنا موقفين الديمو.
export const MOCK_SUPERVISOR_TEAMS = DEMO_MODE_ENABLED ? [
  {
    id: "mock-team-1",
    name: "Team Atlas",
    projectTitle: "Campus Navigation Assistant",
    projectDescription:
      "A mobile guide that helps students find classrooms, services, and accessible routes across campus.",
    projectStatus: "In Progress",
    leaderName: "Lina Ahmed",
    memberCount: 3,
    capacity: 4,
    createdAt: "2026-09-10T00:00:00.000Z",
    status: "Active",
    supervisorId: "demo-supervisor",
    supervisorAssignmentStatus: "accepted",
    members: [
      {
        name: "Lina Ahmed",
        universityId: "DEMO-UNI-001",
        role: "Team Leader",
      },
      {
        name: "Zaid Nasser",
        universityId: "DEMO-UNI-002",
        role: "Member",
      },
      {
        name: "Sara Mahmoud",
        universityId: "DEMO-UNI-003",
        role: "Member",
      },
    ],
  },
  {
    id: "mock-team-2",
    name: "Team Cedar",
    projectTitle: "Smart Energy Monitor",
    projectDescription:
      "A dashboard concept for tracking building energy use and highlighting practical ways to reduce consumption.",
    projectStatus: "Awaiting Approval",
    leaderName: "Omar Khalid",
    memberCount: 4,
    capacity: 4,
    createdAt: "2026-10-04T00:00:00.000Z",
    status: "Pending",
    supervisorId: "demo-supervisor",
    supervisorAssignmentStatus: "accepted",
    members: [
      {
        name: "Omar Khalid",
        universityId: "DEMO-UNI-004",
        role: "Team Leader",
      },
      {
        name: "Amal Younis",
        universityId: "DEMO-UNI-005",
        role: "Member",
      },
      {
        name: "Yusuf Hadi",
        universityId: "DEMO-UNI-006",
        role: "Member",
      },
      {
        name: "Hana Rami",
        universityId: "DEMO-UNI-007",
        role: "Member",
      },
    ],
  },
  {
    id: "mock-team-3",
    name: "Team Willow",
    projectTitle: "Accessible Study Planner",
    projectDescription:
      "A study-planning concept with accessible scheduling tools and reminders for a range of learning needs.",
    projectStatus: "Archived",
    leaderName: "Maya Saleh",
    memberCount: 2,
    capacity: 4,
    createdAt: "2026-08-21T00:00:00.000Z",
    status: "Dissolved",
    supervisorId: "demo-supervisor",
    supervisorAssignmentStatus: "accepted",
    members: [
      {
        name: "Maya Saleh",
        universityId: "DEMO-UNI-008",
        role: "Team Leader",
      },
      {
        name: "Yara Samir",
        universityId: "DEMO-UNI-009",
        role: "Member",
      },
    ],
  },
  {
    id: "mock-team-4",
    name: "Team Juniper",
    projectTitle: "Research Collaboration Hub",
    projectDescription:
      "A shared workspace concept that helps student researchers organize notes, sources, and project milestones.",
    projectStatus: "In Progress",
    leaderName: "Noah Ibrahim",
    memberCount: 3,
    capacity: 4,
    createdAt: "2026-09-28T00:00:00.000Z",
    status: "Active",
    supervisorId: "demo-supervisor-2",
    supervisorAssignmentStatus: "accepted",
    members: [
      {
        name: "Noah Ibrahim",
        universityId: "DEMO-UNI-010",
        role: "Team Leader",
      },
      {
        name: "Rana Fadi",
        universityId: "DEMO-UNI-011",
        role: "Member",
      },
      {
        name: "Tariq Amin",
        universityId: "DEMO-UNI-012",
        role: "Member",
      },
    ],
  },
] : [];
