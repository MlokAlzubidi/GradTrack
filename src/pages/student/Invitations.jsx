import { useCallback, useEffect, useState } from "react";
import StudentNavbar from "../../components/layout/StudentNavbar";
import "./Invitations.css";
import {
  acceptInvitation,
  apiErrorMessage,
  declineInvitation,
  fetchMyInvitations,
  fetchMyTeam,
  MAX_TEAM_MEMBERS,
} from "../../services/teamApi";

const STUDENT_KEY = "gradtrack-current-student";

function readSessionStudent() {
  try { return JSON.parse(sessionStorage.getItem(STUDENT_KEY) || "null"); } catch { return null; }
}

export default function Invitations() {
  const [student, setStudent] = useState(readSessionStudent);
  const [currentTeam, setCurrentTeam] = useState(null);
  const [pending, setPending] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("info");
  const hasTeam = Boolean(currentTeam);

  function showMessage(text, type = "info") {
    setMessage(text);
    setMessageType(type);
  }

  const refresh = useCallback(async () => {
    try {
      const [team, invitations] = await Promise.all([fetchMyTeam(), fetchMyInvitations()]);
      setCurrentTeam(team);
      setPending(invitations);
      setStudent(readSessionStudent());
    } catch (error) {
      showMessage(apiErrorMessage(error, "Could not load your invitations."), "error");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);

  async function handleAccept(invitation) {
    setMessage("");
    setBusyId(invitation.id);
    try {
      const team = await acceptInvitation(invitation.id);
      setCurrentTeam(team);
      setStudent(readSessionStudent());
      setPending(await fetchMyInvitations());
      showMessage(`You joined ${team?.name || invitation.teamName} successfully. Other pending invitations remain available.`, "success");
    } catch (error) {
      showMessage(apiErrorMessage(error, "Could not accept the invitation. Please try again."), "error");
      await refresh();
    } finally {
      setBusyId("");
    }
  }

  async function handleDecline(invitation) {
    setMessage("");
    setBusyId(invitation.id);
    try {
      await declineInvitation(invitation.id);
      setPending((items) => items.filter((item) => item.id !== invitation.id));
      showMessage(`You declined the invitation to ${invitation.teamName || "this team"}.`);
    } catch (error) {
      showMessage(apiErrorMessage(error, "Could not save your response. Please try again."), "error");
      await refresh();
    } finally {
      setBusyId("");
    }
  }

  const teamStatus = hasTeam
    ? (String(currentTeam.leaderId) === String(student?.universityId) ? "leader" : "member")
    : "no-team";

  return (
    <div className="invitations-page student-layout">
      <StudentNavbar teamStatus={teamStatus} />
      <main className="invitations-content">
        <header className="invitations-header">
          <p className="invitations-eyebrow">TEAM MANAGEMENT</p>
          <h1>Team Invitations</h1>
          <p>Review invitations sent to your university ID and decide whether to join a team.</p>
        </header>
        {message && <p className={`invitations-message ${messageType}`} role="status">{message}</p>}
        {hasTeam && <p className="invitations-message" role="status">You are currently in {currentTeam.name || "a team"}. Accept is disabled until you leave your current team. Other invitations will remain pending.</p>}
        {isLoading ? (
          <section className="invitations-empty-state"><p>Loading invitations...</p></section>
        ) : pending.length === 0 ? (
          <section className="invitations-empty-state"><h2>No pending invitations</h2><p>When a Team Leader invites your university ID, the invitation will appear here.</p></section>
        ) : (
          <section className="invitations-list">
            {pending.map((invitation) => {
              const isFull = invitation.memberCount >= MAX_TEAM_MEMBERS;
              const isBusy = busyId === invitation.id;
              return (
                <article className="invitation-card" key={invitation.id}>
                  <div className="invitation-details">
                    <h2>{invitation.teamName}</h2>
                    <p>Invited by: {invitation.leaderName}</p>
                    <p>Team Size: {invitation.memberCount}/{MAX_TEAM_MEMBERS} students</p>
                    {hasTeam && <span className="invitation-full-label">Leave your current team before accepting</span>}
                    {isFull && <span className="invitation-full-label">Team is full</span>}
                  </div>
                  <div className="invitation-actions">
                    <button type="button" className="invitation-accept" onClick={() => handleAccept(invitation)} disabled={hasTeam || isFull || Boolean(busyId)}>{isBusy ? "Saving..." : "Accept"}</button>
                    <button type="button" className="invitation-decline" onClick={() => handleDecline(invitation)} disabled={Boolean(busyId)}>Decline</button>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </main>
    </div>
  );
}
