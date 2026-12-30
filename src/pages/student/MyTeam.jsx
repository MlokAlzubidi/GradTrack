import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { LogOut } from "lucide-react";
import StudentNavbar from "../../components/layout/StudentNavbar";
import { apiErrorMessage, fetchMyTeam, leaveTeam, MAX_TEAM_MEMBERS } from "../../services/teamApi";
import "./MyTeam.css";

const CURRENT_STUDENT_KEY = "gradtrack-current-student";

// قراءة الحساب الحالي من التبويب الحالي فقط.
function readCurrentStudent() {
  try {
    const savedStudent = sessionStorage.getItem(
      CURRENT_STUDENT_KEY
    );

    return savedStudent ? JSON.parse(savedStudent) : null;
  } catch {
    return null;
  }
}

// تجهيز بيانات الصفحة من الفريق اللي رجع من الباكند.
function buildTeamData(team, error = "") {
  const student = readCurrentStudent();

  if (!team) {
    return { student, team: null, members: [], teamStatus: "no-team", error, isLoading: false };
  }

  const teamStatus =
    String(team.leaderId) === String(student?.universityId)
      ? "leader"
      : "member";

  const members = team.members.map((member) => ({
    ...member,
    role: member.role === "leader" ? "Team Leader" : "Member",
  }));

  return { student, team, members, teamStatus, error, isLoading: false };
}

function MyTeam() {
  const [teamData, setTeamData] = useState(() => ({
    student: readCurrentStudent(),
    team: null,
    members: [],
    teamStatus: readCurrentStudent()?.teamStatus || "no-team",
    error: "",
    isLoading: true,
  }));
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("info");
  const [isLeaving, setIsLeaving] = useState(false);
  const { team, members, teamStatus, error, isLoading } = teamData;

  const refreshTeam = useCallback(async () => {
    try {
      setTeamData(buildTeamData(await fetchMyTeam()));
    } catch (requestError) {
      setTeamData(buildTeamData(null, apiErrorMessage(requestError, "Could not load your team.")));
    }
  }, []);

  useEffect(() => {
    refreshTeam();
    window.addEventListener("focus", refreshTeam);
    return () => window.removeEventListener("focus", refreshTeam);
  }, [refreshTeam]);

  async function handleLeaveTeam() {
    if (!team) return;
    if (!window.confirm(`Leave ${team.name || "this team"}? Your pending invitations will remain available.`)) return;

    setIsLeaving(true);
    try {
      await leaveTeam(team.id);
      setTeamData(buildTeamData(null));
      setMessageType("success");
      setMessage(`You left ${team.name || "the team"}. Your pending invitations are still available.`);
    } catch (requestError) {
      setMessageType("error");
      setMessage(apiErrorMessage(requestError, "Could not leave the team. Please try again."));
    } finally {
      setIsLeaving(false);
    }
  }

  const leaderName =
    team?.leaderName ||
    members.find((member) => member.role === "Team Leader")?.name ||
    "Team Leader";

  return (
    <div className="my-team-page student-layout">
      <StudentNavbar teamStatus={teamStatus} />

      <main className="my-team-content">
        <header className="my-team-header">
          <p className="my-team-eyebrow">TEAM MANAGEMENT</p>

          <h1>My Team</h1>

          <p>
            View your graduation team, its members, and team
            information.
          </p>
        </header>

        {message && <p className={`my-team-feedback ${messageType}`} role="status">{message}</p>}

        {isLoading ? (
          <section className="my-team-details">
            <p>Loading your team...</p>
          </section>
        ) : error ? (
          <section className="my-team-details">
            <h2>Unable to Load Team</h2>
            <p>{error}</p>
          </section>
        ) : !team ? (
          <section className="my-team-empty">
            <div
              className="my-team-empty-icon"
              aria-hidden="true"
            >
              🎓
            </div>

            <h2>You are not part of a team yet</h2>

            <p>
              Create a new team or check your invitations to get
              started with your graduation project.
            </p>

            <div className="my-team-actions">
              {teamStatus === "no-team" && (
                  <Link
                    to="/student/create-team"
                    className="my-team-secondary-link"
                  >
                    Create Team
                  </Link>
                )}

              <Link
                to="/student/invitations"
                className="my-team-secondary-link"
              >
                View Invitations
              </Link>
            </div>
          </section>
        ) : (
          <>
            <section className="my-team-details">
              <div className="my-team-details-heading">
                <div>
                  <p className="my-team-eyebrow">YOUR TEAM</p>
                  <h2>{team.name}</h2>
                  <p>Team Leader: {leaderName}</p>
                </div>

                <div className="my-team-capacity">
                  <span>Team Size</span>
                  <strong>
                    {members.length} / {MAX_TEAM_MEMBERS}
                  </strong>
                </div>
              </div>

              <div className="my-team-role-note">
                You are{" "}
                <strong>
                  {teamStatus === "leader"
                    ? "the Team Leader"
                    : "a Team Member"}
                </strong>
                .
              </div>

              {teamStatus === "member" && (
                <button type="button" className="my-team-leave-button" onClick={handleLeaveTeam} disabled={isLeaving}>
                  <LogOut size={16} strokeWidth={2} aria-hidden="true" />
                  Leave Team
                </button>
              )}

              {teamStatus === "leader" && members.length > 1 && (
                <p className="my-team-leader-leave-note" role="note">
                  Team Leaders cannot leave while other members depend on them. Transfer leadership before leaving; leadership transfer is not available yet.
                </p>
              )}
            </section>

            <section className="my-team-members-section">
              <div className="my-team-members-heading">
                <h2>Team Members</h2>

                <span>
                  {members.length}{" "}
                  {members.length === 1 ? "student" : "students"}
                </span>
              </div>

              <div className="my-team-members-list">
                {members.map((member) => (
                  <article
                    className="my-team-member-card"
                    key={member.universityId}
                  >
                    <div
                      className="my-team-member-avatar"
                      aria-hidden="true"
                    >
                      {member.name.charAt(0).toUpperCase()}
                    </div>

                    <div className="my-team-member-info">
                      <h3>{member.name}</h3>
                      <p>
                        University ID: {member.universityId}
                      </p>
                    </div>

                    <span
                      className={
                        member.role === "Team Leader"
                          ? "my-team-member-role leader"
                          : "my-team-member-role"
                      }
                    >
                      {member.role}
                    </span>
                  </article>
                ))}
              </div>
            </section>
          </>
        )}

      </main>
    </div>
  );
}

export default MyTeam;
