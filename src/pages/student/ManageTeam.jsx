
import { useCallback, useEffect, useState } from "react";
import StudentNavbar from "../../components/layout/StudentNavbar";
import "./ManageTeam.css";
import {
  apiErrorMessage,
  fetchMyTeam,
  fetchTeamInvitations,
  inviteMember,
  leaveTeam,
  MAX_TEAM_MEMBERS,
  removeMember,
} from "../../services/teamApi";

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

// تجهيز قائمة الأعضاء للعرض.
function buildTeamData(team, error = "") {
  if (!team) return { team: null, members: [], error, isLoading: false };

  const members = team.members.map((member) => ({
    ...member,
    role: member.role === "leader" ? "Team Leader" : "Member",
  }));

  return { team, members, error, isLoading: false };
}

function ManageTeam() {
  const [currentStudent, setCurrentStudent] = useState(readCurrentStudent);
  const [teamData, setTeamData] = useState({ team: null, members: [], error: "", isLoading: true });

  const [inviteUniversityId, setInviteUniversityId] = useState("");
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("info");
  const [isBusy, setIsBusy] = useState(false);

  const [pendingInvitations, setPendingInvitations] = useState([]);

  const team = teamData.team;
  const members = teamData.members;
  const studentId = currentStudent?.universityId;

  const isLeader =
    Boolean(team) &&
    String(team.leaderId) === String(studentId);

  const memberIds = team ? team.memberIds : [];

  const refreshTeam = useCallback(async () => {
    try {
      const latestTeam = await fetchMyTeam();
      setCurrentStudent(readCurrentStudent());
      setTeamData(buildTeamData(latestTeam));

      // الدعوات المعلّقة بتظهر للقائد بس.
      const student = readCurrentStudent();
      if (latestTeam && String(latestTeam.leaderId) === String(student?.universityId)) {
        setPendingInvitations(await fetchTeamInvitations(latestTeam.id));
      } else {
        setPendingInvitations([]);
      }
    } catch (error) {
      setTeamData(buildTeamData(null, apiErrorMessage(error, "Could not load your team.")));
    }
  }, []);

  useEffect(() => {
    refreshTeam();
    window.addEventListener("focus", refreshTeam);
    return () => window.removeEventListener("focus", refreshTeam);
  }, [refreshTeam]);

  function showMessage(text, type = "info") {
    setMessage(text);
    setMessageType(type);
  }

  // إرسال دعوة باستخدام الرقم الجامعي للطالب.
  async function handleSendInvitation(event) {
    event.preventDefault();
    showMessage("");

    const targetId = inviteUniversityId.trim();

    if (!targetId) {
      showMessage("Please enter the student's university ID.", "error");
      return;
    }

    if (!/^\d{11}$/.test(targetId)) {
      showMessage("University ID must contain exactly 11 digits.", "error");
      return;
    }

    if (!team || !isLeader) {
      showMessage("Only the Team Leader can send invitations.", "error");
      return;
    }

    setIsBusy(true);
    try {
      await inviteMember(team.id, targetId);
      setInviteUniversityId("");
      setPendingInvitations(await fetchTeamInvitations(team.id));
      showMessage(`Invitation sent to ${targetId}.`, "success");
    } catch (error) {
      showMessage(apiErrorMessage(error, "Could not send the invitation."), "error");
    } finally {
      setIsBusy(false);
    }
  }

  // إزالة عضو عادي من الفريق.
  async function handleRemoveMember(member) {
    if (!team || !isLeader) {
      showMessage("Only the Team Leader can remove members.", "error");
      return;
    }

    if (member.role === "Team Leader") {
      showMessage("The Team Leader cannot be removed.", "error");
      return;
    }

    if (
      !window.confirm(
        `Remove ${member.name} from ${team.name}?`
      )
    ) {
      return;
    }

    setIsBusy(true);
    try {
      const updatedTeam = await removeMember(team.id, member.userId);
      setTeamData(buildTeamData(updatedTeam));
      showMessage(
        `${member.name} was removed from the team.`,
        "success"
      );
    } catch (error) {
      showMessage(apiErrorMessage(error, "Could not update the team."), "error");
    } finally {
      setIsBusy(false);
    }
  }

  async function handleLeaveTeam() {
    if (!team || !studentId) return;
    if (isLeader) {
      showMessage("Team Leaders cannot leave while they are responsible for the team.", "error");
      return;
    }
    if (!window.confirm(`Leave ${team.name}? You can accept a pending invitation after leaving.`)) return;

    setIsBusy(true);
    try {
      await leaveTeam(team.id);
      setCurrentStudent(readCurrentStudent());
      setTeamData(buildTeamData(null));
      showMessage(`You left ${team.name}. Your pending invitations are still available.`, "success");
    } catch (error) {
      showMessage(apiErrorMessage(error, "Could not leave the team. Please try again."), "error");
    } finally {
      setIsBusy(false);
    }
  }

  const teamStatus = team
    ? isLeader
      ? "leader"
      : "member"
    : currentStudent?.teamStatus || "no-team";

  return (
    <div className="manage-team-page student-layout">
      <StudentNavbar teamStatus={teamStatus} />

      <main className="manage-team-content">
        <header className="manage-team-header">
          <p className="manage-team-eyebrow">TEAM MANAGEMENT</p>

          <h1>Manage Team</h1>

          <p>
            View your team members and manage team membership.
          </p>
        </header>

        {message && (
          <p
            className={`manage-team-message ${messageType}`}
            role="status"
          >
            {message}
          </p>
        )}

        {teamData.isLoading ? (
          <section className="manage-team-summary">
            <p>Loading your team...</p>
          </section>
        ) : teamData.error ? (
          <section className="manage-team-summary">
            <h2>Unable to Load Team</h2>
            <p>{teamData.error}</p>
          </section>
        ) : !team ? (
          <section className="manage-team-summary">
            <div>
              <h2>You are not in a team yet</h2>
              <p>Create a team to start managing your project.</p>
            </div>
          </section>
        ) : (
          <>
            <section className="manage-team-summary">
              <div>
                <h2>{team.name}</h2>
                <p>Team Leader: {team.leaderName}</p>
              </div>

              <div className="manage-team-capacity">
                <span>Team Size</span>
                <strong>{memberIds.length} / {MAX_TEAM_MEMBERS}</strong>
              </div>
            </section>

            {isLeader ? (
              <p className="manage-team-leader-leave-note">Team Leaders cannot leave while they are responsible for this team. Leadership transfer is not available.</p>
            ) : (
              <button type="button" className="manage-team-leave" onClick={handleLeaveTeam} disabled={isBusy}>Leave Team</button>
            )}

            <section className="manage-team-members">
              <div className="manage-team-section-header">
                <h2>Team Members</h2>
                <span>
                  {members.length}{" "}
                  {members.length === 1 ? "student" : "students"}
                </span>
              </div>

              {members.map((member) => (
                <article
                  className="manage-team-member"
                  key={member.universityId}
                >
                  <div className="manage-team-avatar" aria-hidden="true">
                    {(member.name || "?").charAt(0).toUpperCase()}
                  </div>

                  <div className="manage-team-member-info">
                    <h3>{member.name || "Unnamed student"}</h3>
                    <p>University ID: {member.universityId}</p>
                  </div>

                  <span
                    className={
                      member.role === "Team Leader"
                        ? "manage-team-role leader"
                        : "manage-team-role"
                    }
                  >
                    {member.role}
                  </span>

                  {isLeader &&
                    member.role !== "Team Leader" && (
                      <button
                        type="button"
                        className="manage-team-remove"
                        onClick={() => handleRemoveMember(member)}
                        disabled={isBusy}
                      >
                        Remove
                      </button>
                    )}
                </article>
              ))}
            </section>

            {isLeader && (
              <section className="manage-team-invite-card">
                <div>
                  <p className="manage-team-eyebrow">
                    BUILD YOUR TEAM
                  </p>

                  <h2>Invite Team Members</h2>

                  <p>
                    Enter a registered student's university ID.
                    Invitations are only accepted after the student
                    responds from their own account.
                  </p>

                  <p className="manage-team-invite-capacity">
                    {MAX_TEAM_MEMBERS - memberIds.length} team{" "}
                    {MAX_TEAM_MEMBERS - memberIds.length === 1
                      ? "place"
                      : "places"}{" "}
                    remaining.
                  </p>
                </div>

                <form
                  className="manage-team-invite-form"
                  onSubmit={handleSendInvitation}
                >
                  <label htmlFor="inviteUniversityId">
                    Student University ID
                  </label>

                  <div className="manage-team-invite-controls">
                    <input
                      id="inviteUniversityId"
                      name="inviteUniversityId"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="e.g. 20230000002"
                      value={inviteUniversityId}
                      onChange={(event) => {
                        setInviteUniversityId(event.target.value);
                        setMessage("");
                      }}
                      disabled={memberIds.length >= MAX_TEAM_MEMBERS}
                      required
                    />

                    <button
                      type="submit"
                      disabled={isBusy || memberIds.length >= MAX_TEAM_MEMBERS}
                    >
                      Send Invitation
                    </button>
                  </div>
                </form>

                {pendingInvitations.length > 0 && (
                  <div className="manage-team-pending">
                    <h3>Pending Invitations</h3>

                    {pendingInvitations.map((invitation) => (
                      <div
                        className="manage-team-pending-item"
                        key={invitation.id}
                      >
                        <div>
                          <strong>
                            {invitation.invitedStudentName}
                          </strong>
                          <span>
                            University ID: {invitation.invitedStudentId}
                          </span>
                        </div>

                        <span className="manage-team-role">
                          Pending
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}

      </main>
    </div>
  );
}

export default ManageTeam;
