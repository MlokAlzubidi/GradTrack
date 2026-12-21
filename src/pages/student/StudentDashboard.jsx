import { Link } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  FolderKanban,
  Mail,
  Plus,
  Send,
  Sparkles,
  Upload,
  UsersRound,
} from "lucide-react";
import StudentNavbar from "../../components/layout/StudentNavbar";
import "./StudentDashboard.css";

const CURRENT_STUDENT_KEY = "gradtrack-current-student";
const TEAMS_STORAGE_KEY = "gradtrack-teams";
const TASKS_STORAGE_KEY = "gradtrack-team-tasks";
const MAX_TEAM_MEMBERS = 4;

// قراءة البيانات المشتركة المحفوظة بصيغة JSON بأمان.
function readLocalData(key, fallback) {
  try {
    const savedValue = localStorage.getItem(key);

    return savedValue === null
      ? fallback
      : JSON.parse(savedValue);
  } catch {
    return fallback;
  }
}

// قراءة الحساب الحالي من جلسة هذا التبويب فقط.
function getCurrentStudent() {
  try {
    const savedStudent = sessionStorage.getItem(
      CURRENT_STUDENT_KEY
    );

    const student = savedStudent
      ? JSON.parse(savedStudent)
      : null;

    return student && typeof student === "object"
      ? student
      : null;
  } catch {
    return null;
  }
}

// توحيد معرفات أعضاء الفريق، مع منع التكرار.
function getTeamMemberIds(team) {
  if (!team) return [];

  return [
    ...new Set(
      [
        team.leaderId,
        ...(Array.isArray(team.memberIds) ? team.memberIds : []),
        ...(Array.isArray(team.members)
          ? team.members.map(
              (member) => member.universityId || member.id
            )
          : []),
      ].filter(Boolean)
    ),
  ];
}

// قراءة بيانات الطالب والفريق والمهام.
function getDashboardData() {
  const student = getCurrentStudent();

  const teams = readLocalData(TEAMS_STORAGE_KEY, []);
  const savedTasks = readLocalData(TASKS_STORAGE_KEY, []);

  const safeTeams = Array.isArray(teams) ? teams : [];
  const safeTasks = Array.isArray(savedTasks) ? savedTasks : [];

  let team = null;

  if (student?.universityId) {
    // البحث عن الفريق باستخدام teamId أولًا.
    if (student.teamId) {
      team =
        safeTeams.find(
          (item) => item.id === student.teamId
        ) || null;
    }

    // البحث عن عضوية الطالب إذا لم يُعثر على الفريق.
    if (!team) {
      team =
        safeTeams.find((item) =>
          getTeamMemberIds(item).includes(
            student.universityId
          )
        ) || null;
    }
  }

  // تحديد صلاحية الطالب من بيانات الفريق الفعلية.
  const teamStatus = team
    ? team.leaderId === student?.universityId
      ? "leader"
      : "member"
    : student?.teamStatus === "leader" ||
        student?.teamStatus === "member"
      ? student.teamStatus
      : "no-team";

  const hasTeam =
    teamStatus === "leader" || teamStatus === "member";

  // عرض مهام الفريق الحالي فقط.
  const teamTasks = team
    ? safeTasks.filter(
        (task) => task && task.teamId === team.id
      )
    : [];

  // المهام المسندة للطالب الحالي من فريقه.
  const myTasks = teamTasks.filter(
    (task) => task.assigneeId === student?.universityId
  );

  const completedMyTasks = myTasks.filter(
    (task) => task.status === "Completed"
  ).length;

  const teamMemberCount = team
    ? getTeamMemberIds(team).length
    : 0;

  return {
    student,
    team,
    teamStatus,
    hasTeam,
    myTasks,
    allTasks: teamTasks,
    completedMyTasks,
    teamMemberCount,
  };
}

function StudentDashboard() {
  const {
    student,
    team,
    teamStatus,
    hasTeam,
    myTasks,
    allTasks,
    completedMyTasks,
    teamMemberCount,
  } = getDashboardData();

  const isLeader = teamStatus === "leader";

  const studentName = student?.name?.trim() || "Student";
  const greetingName = studentName.split(/\s+/)[0];

  // الإجراءات السريعة حسب حالة الطالب وصلاحياته.
  const actions = !hasTeam
    ? [
        {
          icon: UsersRound,
          title: "Create a Team",
          description:
            "Start your graduation project journey by creating a team.",
          link: "/student/create-team",
          label: "Create Team",
        },
        {
          icon: Mail,
          title: "Team Invitations",
          description:
            "Review invitations sent to your university ID.",
          link: "/student/invitations",
          label: "View Invitations",
        },
      ]
    : isLeader
      ? [
          {
            icon: UsersRound,
            title: "Manage Team",
            description:
              "View team members and manage your team.",
            link: "/student/manage-team",
            label: "Manage Team",
          },
          {
            icon: ClipboardCheck,
            title: "Team Tasks",
            description:
              "Review every task and shared deliverable.",
            link: "/student/team-tasks",
            label: "View Team Tasks",
          },
          {
            icon: CheckCircle2,
            title: "Manage Tasks",
            description:
              "Create tasks and assign them to yourself or your members.",
            link: "/student/manage-tasks",
            label: "Manage Tasks",
          },
          {
            icon: BarChart3,
            title: "Tasks & Progress",
            description:
              "Monitor completion, workload, and overdue tasks.",
            link: "/student/tasks-progress",
            label: "View Progress",
          },
          {
            icon: FileText,
            title: "Project Registration",
            description:
              "Open your graduation project registration.",
            link: "/student/project-registration",
            label: "Open Registration",
          },
          {
            icon: Upload,
            title: "Submit Proposal",
            description:
              "Submit or revise the project proposal.",
            link: "/student/submit-proposal",
            label: "Open Proposal",
          },
        ]
      : [
          {
            icon: UsersRound,
            title: "My Team",
            description:
              "View your team and its members.",
            link: "/student/team",
            label: "View Team",
          },
          {
            icon: CheckCircle2,
            title: "My Tasks",
            description:
              "Review assigned tasks and update their status.",
            link: "/student/tasks",
            label: "View My Tasks",
          },
          {
            icon: ClipboardCheck,
            title: "Team Tasks",
            description:
              "Explore tasks and deliverables shared by teammates.",
            link: "/student/team-tasks",
            label: "View Team Tasks",
          },
          {
            icon: FileText,
            title: "Proposal Status & Feedback",
            description:
              "Read the proposal status and supervisor feedback.",
            link: "/student/proposal-status",
            label: "View Feedback",
          },
        ];

  const teamDescription = !hasTeam
    ? "Create a team or accept an invitation to get started."
    : team
      ? `${teamMemberCount} of ${MAX_TEAM_MEMBERS} team members`
      : "Your team workspace is ready.";

  const taskDescription = !hasTeam
    ? "Tasks become available after you join a team."
    : isLeader
      ? `${allTasks.length} tasks currently assigned to your team.`
      : `${myTasks.length} tasks assigned to you, ${completedMyTasks} completed.`;

  return (
    <div className="student-dashboard student-layout">
      <StudentNavbar teamStatus={teamStatus} />

      <main className="dashboard-content">
        <header className="dashboard-header">
          <div>
            <p className="dashboard-eyebrow">
              STUDENT WORKSPACE
            </p>

            <h1>Welcome back, {greetingName}!</h1>

            <p className="dashboard-subtitle">
              Your graduation project journey, organized in one place.
            </p>
          </div>

          <svg className="dashboard-header-waves" viewBox="0 0 1100 180" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="dashboard-wave-lower" x1="0" y1="0" x2="1" y2="0.2">
                <stop offset="0%" stopColor="#78927b" stopOpacity="0.02" />
                <stop offset="48%" stopColor="#78927b" stopOpacity="0.3" />
                <stop offset="100%" stopColor="#d9e7d8" stopOpacity="0.12" />
              </linearGradient>
              <linearGradient id="dashboard-wave-upper" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#78927b" stopOpacity="0.02" />
                <stop offset="100%" stopColor="#78927b" stopOpacity="0.24" />
              </linearGradient>
              <linearGradient id="dashboard-wave-shadow" x1="0" y1="0" x2="0.8" y2="1">
                <stop offset="0%" stopColor="#527760" stopOpacity="0.2" />
                <stop offset="100%" stopColor="#294638" stopOpacity="0.04" />
              </linearGradient>
            </defs>
            <path d="M0 148C165 145 287 164 420 146C537 130 609 77 712 79C812 81 858 126 948 116C1017 108 1060 83 1100 79V180H0Z" fill="url(#dashboard-wave-lower)" />
            <path d="M0 164C203 159 313 176 444 157C546 142 601 111 676 114C767 118 821 164 917 156C1001 150 1045 128 1100 124V180H0Z" fill="url(#dashboard-wave-shadow)" />
            <path d="M613 0C686 32 715 76 786 91C882 111 970 48 1100 27V0Z" fill="url(#dashboard-wave-upper)" />
          </svg>

          <div className="dashboard-hero-art" aria-hidden="true">
            <svg
              className="dashboard-hero-svg"
              viewBox="0 0 200 160"
              preserveAspectRatio="none"
              focusable="false"
            >
              <defs>
                <linearGradient id="dashboard-cap-top" x1="0.08" y1="0.12" x2="0.94" y2="0.9">
                  <stop offset="0%" stopColor="#78927b" />
                  <stop offset="16%" stopColor="#527760" />
                  <stop offset="52%" stopColor="#355b43" />
                  <stop offset="100%" stopColor="#203d2b" />
                </linearGradient>
                <linearGradient id="dashboard-cap-crown" x1="0.15" y1="0" x2="0.8" y2="1">
                  <stop offset="0%" stopColor="#527760" />
                  <stop offset="30%" stopColor="#355b43" />
                  <stop offset="74%" stopColor="#294638" />
                  <stop offset="100%" stopColor="#203d2b" />
                </linearGradient>
                <linearGradient id="dashboard-cap-bevel" x1="0" y1="0" x2="0.5" y2="1">
                  <stop offset="0%" stopColor="#527760" />
                  <stop offset="100%" stopColor="#294638" />
                </linearGradient>
                <linearGradient id="dashboard-cap-gold" x1="0" y1="0" x2="1" y2="0.25">
                  <stop offset="0%" stopColor="#80652e" />
                  <stop offset="36%" stopColor="#c2b78d" />
                  <stop offset="58%" stopColor="#f5f0df" />
                  <stop offset="100%" stopColor="#c2b78d" />
                </linearGradient>
                <filter id="dashboard-cap-shadow" x="-35%" y="-100%" width="170%" height="300%">
                  <feGaussianBlur stdDeviation="5" />
                </filter>
              </defs>

              <g fill="none" strokeLinecap="round" strokeLinejoin="round" opacity="0.96">
                <path d="M54 143C33 126 23 103 28 80" stroke="#c2b78d" strokeWidth="2.2" />
                <path d="M151 143C174 126 187 103 182 80" stroke="#c2b78d" strokeWidth="2.2" />
              </g>
              <g>
                <path d="M45 135C34 134 27 128 24 120C35 121 42 126 45 135Z" fill="#c2b78d" />
                <path d="M34 119C25 115 21 108 22 100C31 103 36 110 34 119Z" fill="#d9e7d8" />
                <path d="M29 101C22 94 22 86 26 79C33 86 34 94 29 101Z" fill="#c2b78d" />
                <path d="M47 123C40 115 40 107 45 101C50 109 51 117 47 123Z" fill="#d9e7d8" />
                <path d="M160 135C171 134 178 128 181 120C170 121 163 126 160 135Z" fill="#c2b78d" />
                <path d="M171 119C180 115 184 108 183 100C174 103 169 110 171 119Z" fill="#d9e7d8" />
                <path d="M178 101C185 94 185 86 181 79C174 86 173 94 178 101Z" fill="#c2b78d" />
                <path d="M158 123C165 115 165 107 160 101C155 109 154 117 158 123Z" fill="#d9e7d8" />
              </g>

              <ellipse cx="98" cy="146" rx="61" ry="8" fill="#203d2b" opacity="0.5" filter="url(#dashboard-cap-shadow)" />
              <path
                d="M63 88 137 88 132 112Q128 135 100 143Q72 135 68 112Z"
                fill="url(#dashboard-cap-crown)"
                stroke="#203d2b"
                strokeWidth="2.2"
              />
              <path d="M72 111Q100 123 128 111" fill="none" stroke="#78927b" strokeWidth="2" opacity="0.68" />
              <path d="M78 130Q100 138 122 130" fill="none" stroke="#d9e7d8" strokeWidth="1.2" opacity="0.22" />
              <path
                d="M16 81 100 112 184 81 179 93 100 124 21 93Z"
                fill="url(#dashboard-cap-bevel)"
                stroke="#203d2b"
                strokeWidth="1.5"
              />
              <path
                d="M16 78 100 48 184 78 100 110Z"
                fill="url(#dashboard-cap-top)"
                stroke="#d9e7d8"
                strokeWidth="1.6"
              />
              <path d="M25 78 100 51 175 78 100 106Z" fill="none" stroke="#d9e7d8" strokeWidth="1" opacity="0.38" />
              <path d="M42 77 100 56 158 77" fill="none" stroke="#fffefa" strokeWidth="1.6" opacity="0.34" />
              <path d="M25 82 100 109 175 82" fill="none" stroke="#78927b" strokeWidth="1.1" opacity="0.58" />

              <circle cx="184" cy="78" r="4" fill="url(#dashboard-cap-gold)" stroke="#80652e" strokeWidth="1" />
              <path d="M184 79C178 87 176 95 178 106" fill="none" stroke="#c2b78d" strokeWidth="3" strokeLinecap="round" />
              <path d="M172 103Q178 99 184 103L183 131Q179 138 173 132Z" fill="url(#dashboard-cap-gold)" stroke="#80652e" strokeWidth="1.1" />
              <path d="M174 107 174 132M177 105 177 136M180 105 180 136M183 107 182 132" fill="none" stroke="#80652e" strokeWidth="1.1" strokeLinecap="round" />

              <g fill="#c2b78d">
                <path d="M45 58 47 51 49 58 56 60 49 62 47 69 45 62 38 60Z" />
                <path d="M61 72 62.5 67 64 72 69 73.5 64 75 62.5 80 61 75 56 73.5Z" />
              </g>
            </svg>
          </div>

          <span className={`dashboard-role ${teamStatus}`}>
            {isLeader
              ? "Team Leader"
              : hasTeam
                ? "Team Member"
                : "Student"}
          </span>
        </header>

        <section className="dashboard-status">
          <div className="dashboard-status-icon">
            {hasTeam ? <Check size={29} strokeWidth={3} /> : <Plus size={29} />}
          </div>

          <div className="dashboard-status-copy">
            <p className="dashboard-card-label">
              YOUR TEAM STATUS
            </p>

            <h2>
              {!hasTeam
                ? "You haven't joined a team yet"
                : isLeader
                  ? "You're leading a team"
                  : "You're part of a team"}
            </h2>

            <p>
              {!hasTeam
                ? "Create a team or check your invitations to get started."
                : isLeader
                  ? "Manage your team, coordinate tasks, and follow your project proposal."
                  : "View your tasks, explore team deliverables, and check project feedback."}
            </p>

            {team && (
              <p>
                <strong>Team:</strong> {team.name}
              </p>
            )}
          </div>

          {hasTeam && (
            <UsersRound
              className="dashboard-status-art"
              size={76}
              strokeWidth={1.35}
              aria-hidden="true"
            />
          )}

          <Link
            className="dashboard-status-link"
            to={
              !hasTeam
                ? "/student/create-team"
                : isLeader
                  ? "/student/manage-team"
                  : "/student/team"
            }
          >
            {!hasTeam
              ? "Get Started"
              : isLeader
                ? "Manage Team"
                : "View My Team"}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </section>

        <section className="dashboard-section">
          <div className="dashboard-section-heading">
            <div>
              <h2>Your Overview</h2>
              <p>A quick look at your current progress.</p>
            </div>
          </div>

          <div className="dashboard-overview-grid">
            <article className="dashboard-overview-card">
              <div className="dashboard-overview-top">
                <span className="dashboard-overview-icon">
                  <UsersRound size={23} />
                </span>
                <UsersRound className="dashboard-overview-art" size={67} aria-hidden="true" />

                <span className="dashboard-muted-label">
                  TEAM
                </span>
              </div>

              <h3>
                {!hasTeam
                  ? "Not joined"
                  : team?.name ||
                    (isLeader ? "Team Leader" : "Team Member")}
              </h3>

              <p>{teamDescription}</p>

              <Link
                to={
                  !hasTeam
                    ? "/student/invitations"
                    : isLeader
                      ? "/student/manage-team"
                      : "/student/team"
                }
              >
                {!hasTeam
                  ? "Check invitations"
                  : isLeader
                    ? "Manage team"
                    : "View team"}{" "}
                →
              </Link>
            </article>

            <article className="dashboard-overview-card">
              <div className="dashboard-overview-top">
                <span className="dashboard-overview-icon">
                  <ClipboardCheck size={23} />
                </span>
                <ClipboardCheck className="dashboard-overview-art" size={68} aria-hidden="true" />

                <span className="dashboard-muted-label">
                  TASKS
                </span>
              </div>

              <h3>
                {!hasTeam
                  ? "Not started"
                  : isLeader
                    ? `${allTasks.length} team tasks`
                    : `${myTasks.length} assigned tasks`}
              </h3>

              <p>{taskDescription}</p>

              {hasTeam && (
                <Link
                  to={
                    isLeader
                      ? "/student/tasks-progress"
                      : "/student/tasks"
                  }
                >
                  {isLeader
                    ? "View progress"
                    : "View my tasks"}{" "}
                  →
                </Link>
              )}
            </article>

            <article className="dashboard-overview-card">
              <div className="dashboard-overview-top">
                <span className="dashboard-overview-icon">
                  <FolderKanban size={23} />
                </span>
                <FolderKanban className="dashboard-overview-art" size={68} aria-hidden="true" />

                <span className="dashboard-muted-label">
                  PROJECT
                </span>
              </div>

              <h3>
                {hasTeam ? "Proposal status" : "Coming next"}
              </h3>

              <p>
                {hasTeam
                  ? "Review the proposal workflow and supervisor feedback."
                  : "Your project proposal comes after team formation."}
              </p>

              {hasTeam && (
                <Link to="/student/proposal-status">
                  View proposal status →
                </Link>
              )}
            </article>
          </div>
        </section>

        <section className="dashboard-section">
          <div className="dashboard-section-heading">
            <div>
              <h2>Quick Actions</h2>

              <p>
                {isLeader
                  ? "Shortcuts to your team leadership responsibilities."
                  : hasTeam
                    ? "The pages you'll use most often."
                    : "Start here to set up your workspace."}
              </p>
            </div>
          </div>

          <div className="dashboard-actions-grid">
            {actions.map((action) => (
              <article
                className="dashboard-action-card"
                key={action.title}
              >
                <span className="dashboard-action-icon" aria-hidden="true">
                  <action.icon size={23} strokeWidth={2.4} />
                </span>
                <action.icon className="dashboard-action-art" size={62} strokeWidth={1.4} aria-hidden="true" />

                <h3>{action.title}</h3>
                <p>{action.description}</p>

                <Link to={action.link}>
                  {action.label}
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </article>
            ))}
          </div>
        </section>

        <footer className="dashboard-footer">
          <span className="dashboard-footer-icon"><Sparkles size={20} /></span>

          <Send className="dashboard-footer-art" size={62} strokeWidth={1.35} aria-hidden="true" />

          <p>
            <strong>Stay organized, one step at a time.</strong>
            <br />
            Keep your team, tasks, and graduation project on track with
            GradTrack.
          </p>
        </footer>

      </main>
    </div>
  );
}

export default StudentDashboard;
