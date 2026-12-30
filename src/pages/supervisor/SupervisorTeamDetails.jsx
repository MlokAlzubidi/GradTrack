import {
  ArrowRightLeft,
  ArrowLeft,
  AlertCircle,
  CalendarDays,
  ClipboardList,
  Crown,
  FileText,
  GraduationCap,
  Plus,
  TriangleAlert,
  UserMinus,
  UserPlus,
  X,
  UsersRound,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { getSupervisorSession } from "../../utils/supervisorAuth";
import {
  PROJECTS_STORAGE_KEY,
  readStorageArray,
  sameId,
} from "../../utils/supervisorAssignments";
import {
  apiErrorMessage,
  fetchSupervisedTeams,
  fetchTeam,
  MAX_TEAM_MEMBERS,
  supervisorAddMember,
  supervisorChangeLeader,
  supervisorDissolveTeam,
  supervisorMoveMember,
  supervisorRemoveMember,
} from "../../services/teamApi";
import "./SupervisorTeamDetails.css";

function getStatusClass(status) {
  return String(status || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function formatDate(value) {
  if (!value) return "Not available";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";

  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function prepareTeamDetails(team, projects) {
  const members = team.members.map((member) => ({
    ...member,
    role: member.role === "leader" ? "Team Leader" : "Member",
  }));
  const project = projects.find((item) => sameId(item.teamId, team.id));
  const status = String(team.status || "active");

  return {
    ...team,
    projectTitle: project?.title || "Project not registered",
    projectDescription: project?.description || "Project description is not available.",
    projectStatus: project?.status || "Not available",
    members,
    memberCount: members.length,
    capacity: MAX_TEAM_MEMBERS,
    status: status.charAt(0).toUpperCase() + status.slice(1),
  };
}

function TeamDetailsUnavailable({ title, message }) {
  return (
    <div className="supervisor-team-details-page">
      <Link
        className="supervisor-team-details-back"
        to="/supervisor/teams"
      >
        <ArrowLeft size={16} />
        Back to Teams
      </Link>

      <section className="supervisor-team-details-unavailable">
        <div className="supervisor-team-details-unavailable-icon">
          <UsersRound size={27} />
        </div>
        <h2>{title}</h2>
        <p>{message}</p>
        <Link
          className="supervisor-team-details-return"
          to="/supervisor/teams"
        >
          Return to Teams Directory
        </Link>
      </section>
    </div>
  );
}

function ManageMembersDialog({ team, availableTeams, onClose, onTeamChanged }) {
  const [activeAction, setActiveAction] = useState("roster");
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState({ text: "", type: "info" });
  const [studentId, setStudentId] = useState("");
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [leaderId, setLeaderId] = useState(
    team.members.find((member) => member.role === "Team Leader")?.universityId || ""
  );
  const [destinationTeamId, setDestinationTeamId] = useState("");
  const [confirmingRemoval, setConfirmingRemoval] = useState(false);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape") onClose();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const selectedMember = team.members.find(
    (member) => member.universityId === selectedMemberId
  );
  const currentLeader = team.members.find((member) => member.role === "Team Leader");

  // تنفيذ أي إجراء على الباكند وتحديث الصفحة بعده.
  async function runAction(action, successText) {
    setIsSaving(true);
    setFeedback({ text: "", type: "info" });
    try {
      await action();
      await onTeamChanged();
      setFeedback({ text: successText, type: "success" });
      return true;
    } catch (error) {
      setFeedback({ text: apiErrorMessage(error, "Could not update the team."), type: "error" });
      return false;
    } finally {
      setIsSaving(false);
    }
  }

  async function handleAddStudent() {
    const id = studentId.trim();
    if (!/^\d{11}$/.test(id)) {
      setFeedback({ text: "University ID must contain exactly 11 digits.", type: "error" });
      return;
    }
    if (await runAction(() => supervisorAddMember(team.id, id), `Student ${id} was added to ${team.name}.`)) {
      setStudentId("");
    }
  }

  async function handleRemoveMember() {
    if (!selectedMember) return;
    const removed = await runAction(
      () => supervisorRemoveMember(team.id, selectedMember.userId),
      `${selectedMember.name} was removed from ${team.name}.`
    );
    setConfirmingRemoval(false);
    if (removed) setSelectedMemberId("");
  }

  async function handleChangeLeader() {
    const newLeader = team.members.find((member) => member.universityId === leaderId);
    if (!newLeader || newLeader.userId === currentLeader?.userId) {
      setFeedback({ text: "Choose a different member to become the team leader.", type: "error" });
      return;
    }
    await runAction(
      () => supervisorChangeLeader(team.id, newLeader.userId),
      `${newLeader.name} is now the team leader.`
    );
  }

  async function handleMoveStudent() {
    if (!selectedMember || !destinationTeamId) return;
    const destination = availableTeams.find((item) => item.id === destinationTeamId);
    const moved = await runAction(
      () => supervisorMoveMember(team.id, selectedMember.userId, destinationTeamId),
      `${selectedMember.name} was moved to ${destination?.name || "the selected team"}.`
    );
    if (moved) {
      setSelectedMemberId("");
      setDestinationTeamId("");
    }
  }

  const actions = [
    { id: "roster", label: "Member list", icon: UsersRound },
    { id: "add", label: "Add student", icon: UserPlus },
    { id: "remove", label: "Remove member", icon: UserMinus },
    { id: "leader", label: "Change team leader", icon: Crown },
    { id: "move", label: "Move student", icon: ArrowRightLeft },
  ];

  return (
    <div
      className="supervisor-members-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="supervisor-members-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="supervisor-members-modal-title"
      >
        <header className="supervisor-members-modal-header">
          <div>
            <span className="supervisor-team-details-eyebrow">TEAM MANAGEMENT</span>
            <h2 id="supervisor-members-modal-title">Manage Members</h2>
            <p>{team.name} <span aria-hidden="true">·</span> {team.members.length} {team.members.length === 1 ? "student" : "students"}</p>
          </div>
          <button
            className="supervisor-members-icon-button"
            type="button"
            onClick={onClose}
            aria-label="Close member management"
          >
            <X size={19} />
          </button>
        </header>

        <div className="supervisor-members-modal-content">
          <nav className="supervisor-members-actions" aria-label="Member management actions">
            {actions.map(({ id, label, icon: Icon }) => (
              <button
                className={`supervisor-members-action ${activeAction === id ? "active" : ""}`}
                type="button"
                key={id}
                onClick={() => {
                  setActiveAction(id);
                  setConfirmingRemoval(false);
                }}
                aria-current={activeAction === id ? "page" : undefined}
              >
                <Icon size={16} />
                <span>{label}</span>
              </button>
            ))}
          </nav>

          <div className="supervisor-members-workspace">
            {feedback.text && (
              <p className={`supervisor-members-feedback ${feedback.type}`} role="status">
                {feedback.text}
              </p>
            )}
            {activeAction === "roster" && (
              <div className="supervisor-members-roster-view">
                <div className="supervisor-members-section-heading">
                  <div>
                    <h3>Current team members</h3>
                    <p>Review each student’s university ID and team role.</p>
                  </div>
                  <span>{team.members.length} total</span>
                </div>
                <div className="supervisor-members-table-wrap">
                  <table className="supervisor-members-table">
                    <thead>
                      <tr>
                        <th scope="col">Student</th>
                        <th scope="col">University ID</th>
                        <th scope="col">Role</th>
                      </tr>
                    </thead>
                    <tbody>
                      {team.members.map((member) => (
                        <tr key={member.universityId}>
                          <td data-label="Student"><strong>{member.name}</strong></td>
                          <td data-label="University ID">{member.universityId}</td>
                          <td data-label="Role">
                            <span className={`supervisor-team-member-role ${member.role === "Team Leader" ? "leader" : ""}`}>
                              {member.role === "Team Leader" && <Crown size={12} />}
                              {member.role}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeAction === "add" && (
              <div className="supervisor-members-form-view">
                <div className="supervisor-members-section-heading">
                  <div>
                    <h3>Add a student</h3>
                    <p>Enter the university ID of the student to add to {team.name}.</p>
                  </div>
                  <UserPlus size={20} />
                </div>
                <label className="supervisor-members-field">
                  <span>University ID</span>
                  <input
                    value={studentId}
                    onChange={(event) => setStudentId(event.target.value)}
                    placeholder="e.g. 20230000002"
                    inputMode="numeric"
                    autoComplete="off"
                  />
                </label>
                <div className="supervisor-members-form-footer">
                  <button className="supervisor-members-primary" type="button" disabled={isSaving || !studentId.trim()} onClick={handleAddStudent}>
                    <Plus size={15} /> Add student
                  </button>
                </div>
              </div>
            )}

            {activeAction === "remove" && (
              <div className="supervisor-members-form-view">
                <div className="supervisor-members-section-heading">
                  <div>
                    <h3>Remove a member</h3>
                    <p>Choose a student currently listed in {team.name}.</p>
                  </div>
                  <UserMinus size={20} />
                </div>
                <label className="supervisor-members-field">
                  <span>Team member</span>
                  <select value={selectedMemberId} onChange={(event) => setSelectedMemberId(event.target.value)}>
                    <option value="">Select a team member</option>
                    {team.members.map((member) => (
                      <option key={member.universityId} value={member.universityId}>
                        {member.name} · {member.universityId}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="supervisor-members-form-footer">
                  <button
                    className="supervisor-members-danger"
                    type="button"
                    disabled={isSaving || !selectedMember || selectedMember.role === "Team Leader"}
                    onClick={() => setConfirmingRemoval(true)}
                  >
                    <UserMinus size={15} /> Remove member
                  </button>
                </div>
              </div>
            )}

            {activeAction === "leader" && (
              <div className="supervisor-members-form-view">
                <div className="supervisor-members-section-heading">
                  <div>
                    <h3>Change team leader</h3>
                    <p>Select a current team member to become the team leader.</p>
                  </div>
                  <Crown size={20} />
                </div>
                <label className="supervisor-members-field">
                  <span>New team leader</span>
                  <select value={leaderId} onChange={(event) => setLeaderId(event.target.value)}>
                    {team.members.map((member) => (
                      <option key={member.universityId} value={member.universityId}>
                        {member.name} · {member.universityId}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="supervisor-members-form-footer">
                  <button className="supervisor-members-primary" type="button" disabled={isSaving || leaderId === currentLeader?.universityId} onClick={handleChangeLeader}>
                    <Crown size={15} /> Update team leader
                  </button>
                </div>
              </div>
            )}

            {activeAction === "move" && (
              <div className="supervisor-members-form-view">
                <div className="supervisor-members-section-heading">
                  <div>
                    <h3>Move a student</h3>
                    <p>Choose a current member and an existing destination team.</p>
                  </div>
                  <ArrowRightLeft size={20} />
                </div>
                <label className="supervisor-members-field">
                  <span>Student</span>
                  <select value={selectedMemberId} onChange={(event) => setSelectedMemberId(event.target.value)}>
                    <option value="">Select a team member</option>
                    {team.members.map((member) => (
                      <option key={member.universityId} value={member.universityId}>
                        {member.name} · {member.universityId}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="supervisor-members-field">
                  <span>Destination team</span>
                  <select value={destinationTeamId} onChange={(event) => setDestinationTeamId(event.target.value)}>
                    <option value="">Select a destination team</option>
                    {availableTeams.filter((availableTeam) => availableTeam.id !== team.id).map((availableTeam) => (
                      <option key={availableTeam.id} value={availableTeam.id}>
                        {availableTeam.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="supervisor-members-form-footer">
                  <button className="supervisor-members-primary" type="button" disabled={isSaving || !selectedMember || !destinationTeamId} onClick={handleMoveStudent}>
                    <ArrowRightLeft size={15} /> Move student
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {confirmingRemoval && selectedMember && (
          <div className="supervisor-members-confirm-backdrop">
            <section className="supervisor-members-confirm" role="alertdialog" aria-modal="true" aria-labelledby="supervisor-members-confirm-title">
              <div className="supervisor-members-confirm-icon"><AlertCircle size={22} /></div>
              <h3 id="supervisor-members-confirm-title">Remove {selectedMember.name}?</h3>
              <p>This student will be removed from {team.name}. Their account stays active.</p>
              <div className="supervisor-members-confirm-actions">
                <button className="supervisor-members-secondary" type="button" onClick={() => setConfirmingRemoval(false)}>Cancel</button>
                <button className="supervisor-members-danger" type="button" disabled={isSaving} onClick={handleRemoveMember}>Confirm removal</button>
              </div>
            </section>
          </div>
        )}
      </section>
    </div>
  );
}

function DissolveTeamDialog({ team, onClose, onDissolved }) {
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleDissolve() {
    setIsSaving(true);
    setError("");
    try {
      await supervisorDissolveTeam(team.id);
      onDissolved();
    } catch (requestError) {
      setError(apiErrorMessage(requestError, "Could not dissolve the team."));
      setIsSaving(false);
    }
  }

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape") onClose();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="supervisor-dissolve-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="supervisor-dissolve-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="supervisor-dissolve-dialog-title"
        aria-describedby="supervisor-dissolve-dialog-description"
      >
        <header className="supervisor-dissolve-dialog-header">
          <div className="supervisor-dissolve-dialog-icon" aria-hidden="true">
            <TriangleAlert size={22} />
          </div>
          <button
            className="supervisor-members-icon-button"
            type="button"
            onClick={onClose}
            aria-label="Close dissolve team confirmation"
          >
            <X size={19} />
          </button>
        </header>

        <div className="supervisor-dissolve-dialog-body">
          <span className="supervisor-team-details-eyebrow">TEAM ACTION</span>
          <h2 id="supervisor-dissolve-dialog-title">Dissolve {team.name}?</h2>
          <p id="supervisor-dissolve-dialog-description" className="supervisor-dissolve-dialog-intro">
            Review the expected effects of dissolving this team:
          </p>
          <ul className="supervisor-dissolve-consequences">
            <li>Team status becomes <strong>"Dissolved"</strong>.</li>
            <li>All student memberships in the team end.</li>
            <li>Student accounts remain active and are not deleted.</li>
            <li>The graduation project and all project data, documents, and submissions are preserved.</li>
            <li>Project status becomes <strong>"Pending Supervisor Review"</strong>.</li>
            <li>The dissolved team cannot accept new members.</li>
          </ul>
          {error && <p className="supervisor-members-feedback error" role="alert">{error}</p>}
        </div>

        <footer className="supervisor-dissolve-dialog-footer">
          <button className="supervisor-members-secondary" type="button" onClick={onClose}>
            Cancel
          </button>
          <button
            className="supervisor-dissolve-confirm-button"
            type="button"
            onClick={handleDissolve}
            disabled={isSaving}
          >
            {isSaving ? "Dissolving..." : "Dissolve Team"}
          </button>
        </footer>
      </section>
    </div>
  );
}

function SupervisorTeamDetails() {
  const [isManagingMembers, setIsManagingMembers] = useState(false);
  const [isConfirmingDissolve, setIsConfirmingDissolve] = useState(false);
  const [rawTeam, setRawTeam] = useState(null);
  const [supervisedTeams, setSupervisedTeams] = useState([]);
  const [loadState, setLoadState] = useState({ isLoading: true, status: 0, message: "" });
  const { teamId } = useParams();
  const navigate = useNavigate();
  const supervisor = getSupervisorSession();
  const savedProjects = readStorageArray(PROJECTS_STORAGE_KEY);

  // بنجيب الفريق من الباكند، والباكند بيتأكد إنه المشرف مسؤول عنه.
  const loadTeam = useCallback(async () => {
    try {
      const [team, teams] = await Promise.all([fetchTeam(teamId), fetchSupervisedTeams()]);
      setRawTeam(team);
      setSupervisedTeams(teams);
      setLoadState({ isLoading: false, status: 200, message: "" });
    } catch (error) {
      setRawTeam(null);
      setLoadState({
        isLoading: false,
        status: error.response?.status || 0,
        message: apiErrorMessage(error, "Could not load the team."),
      });
    }
  }, [teamId]);

  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  if (loadState.isLoading) {
    return (
      <TeamDetailsUnavailable
        title="Loading team"
        message="Please wait while the team details load."
      />
    );
  }

  if (loadState.status === 403) {
    return (
      <TeamDetailsUnavailable
        title="Access denied"
        message="This team is not assigned to your supervision."
      />
    );
  }

  if (!rawTeam || rawTeam.status !== "active") {
    return (
      <TeamDetailsUnavailable
        title="Team not found"
        message={loadState.status && loadState.status !== 404 && loadState.status !== 400
          ? loadState.message
          : "The requested team could not be found."}
      />
    );
  }

  const team = prepareTeamDetails(rawTeam, savedProjects);
  const assignedSupervisor = sameId(supervisor?.id, team.supervisorId)
    ? { ...supervisor, name: supervisor.name || supervisor.fullName }
    : team.supervisorName
      ? { name: team.supervisorName }
      : null;
  const availableTeams = supervisedTeams.map((item) => prepareTeamDetails(item, savedProjects));

  return (
    <div className="supervisor-team-details-page">
      <Link
        className="supervisor-team-details-back"
        to="/supervisor/teams"
      >
        <ArrowLeft size={16} />
        Back to Teams
      </Link>

      <header className="supervisor-team-details-header">
        <div className="supervisor-team-details-header-copy">
          <span className="supervisor-team-details-eyebrow">
            TEAM DETAILS
          </span>
          <h2>{team.name}</h2>
          <p>{team.projectTitle}</p>
        </div>

        <div className="supervisor-team-details-header-side">
          <span
            className={`supervisor-team-details-status ${getStatusClass(
              team.status
            )}`}
          >
            {team.status}
          </span>
          <div className="supervisor-team-details-header-icon">
            <UsersRound size={27} strokeWidth={1.7} />
          </div>
        </div>
      </header>

      <section
        className="supervisor-team-details-panel"
        aria-labelledby="supervisor-team-overview-title"
      >
        <div className="supervisor-team-details-panel-heading">
          <div>
            <h3 id="supervisor-team-overview-title">Team Overview</h3>
            <p>Key details about this supervised team</p>
          </div>
          <div className="supervisor-team-details-panel-icon">
            <ClipboardList size={20} />
          </div>
        </div>

        <div className="supervisor-team-overview-grid">
          <article>
            <span>Project Title</span>
            <strong>{team.projectTitle}</strong>
          </article>
          <article>
            <span>Team Status</span>
            <strong>
              <span
                className={`supervisor-team-details-status ${getStatusClass(
                  team.status
                )}`}
              >
                {team.status}
              </span>
            </strong>
          </article>
          <article>
            <span>Members</span>
            <strong>
              {team.memberCount}/{team.capacity}
            </strong>
          </article>
          <article>
            <span>Created</span>
            <strong className="supervisor-team-details-created">
              <CalendarDays size={15} />
              {formatDate(team.createdAt)}
            </strong>
          </article>
        </div>
      </section>

      <section
        className="supervisor-team-details-panel"
        aria-labelledby="supervisor-team-members-title"
      >
        <div className="supervisor-team-details-panel-heading">
          <div>
            <h3 id="supervisor-team-members-title">Team Members</h3>
            <p>
              {team.members.length}{" "}
              {team.members.length === 1 ? "student" : "students"} in
              this team
            </p>
          </div>
          <div className="supervisor-team-members-heading-actions">
            <button
              className="supervisor-team-manage-members-button"
              type="button"
              onClick={() => setIsManagingMembers(true)}
            >
              <UsersRound size={15} />
              Manage Members
            </button>
            <div className="supervisor-team-details-panel-icon">
              <GraduationCap size={20} />
            </div>
          </div>
        </div>

        <div className="supervisor-team-members-grid">
          {team.members.map((member) => {
            const initials = member.name
              .split(/\s+/)
              .slice(0, 2)
              .map((part) => part[0])
              .join("");

            return (
              <article
                className="supervisor-team-member-card"
                key={member.universityId}
              >
                <div
                  className={`supervisor-team-member-avatar ${
                    member.role === "Team Leader" ? "leader" : ""
                  }`}
                  aria-hidden="true"
                >
                  {initials}
                </div>
                <div className="supervisor-team-member-copy">
                  <strong>{member.name}</strong>
                  <span>{member.universityId}</span>
                </div>
                <span
                  className={`supervisor-team-member-role ${
                    member.role === "Team Leader" ? "leader" : ""
                  }`}
                >
                  {member.role}
                </span>
              </article>
            );
          })}
        </div>
      </section>

      {isManagingMembers && (
        <ManageMembersDialog
          team={team}
          availableTeams={availableTeams}
          onClose={() => setIsManagingMembers(false)}
          onTeamChanged={loadTeam}
        />
      )}

      <section
        className="supervisor-team-details-panel"
        aria-labelledby="supervisor-team-project-title"
      >
        <div className="supervisor-team-details-panel-heading">
          <div>
            <h3 id="supervisor-team-project-title">
              Project Information
            </h3>
            <p>Project overview and supervision details</p>
          </div>
          <div className="supervisor-team-details-panel-icon project">
            <FileText size={20} />
          </div>
        </div>

        <div className="supervisor-team-project-info">
          <article className="supervisor-team-project-description">
            <span>Project Description</span>
            <p>{team.projectDescription}</p>
          </article>
          <article>
            <span>Project Status</span>
            <strong
              className={`supervisor-team-project-status ${getStatusClass(
                team.projectStatus
              )}`}
            >
              {team.projectStatus}
            </strong>
          </article>
          <article>
            <span>Assigned Supervisor</span>
            <strong>
              {assignedSupervisor?.name || "Supervisor information unavailable"}
            </strong>
          </article>
        </div>
      </section>

      <section className="supervisor-team-danger-zone" aria-labelledby="supervisor-team-danger-title">
        <div className="supervisor-team-danger-copy">
          <div className="supervisor-team-danger-icon" aria-hidden="true">
            <TriangleAlert size={18} />
          </div>
          <div>
            <h3 id="supervisor-team-danger-title">Team actions</h3>
            <p>Dissolve this team and end its student memberships.</p>
          </div>
        </div>
        <button
          className="supervisor-team-dissolve-button"
          type="button"
          onClick={() => setIsConfirmingDissolve(true)}
        >
          <TriangleAlert size={15} />
          Dissolve Team
        </button>
      </section>

      {isConfirmingDissolve && (
        <DissolveTeamDialog
          team={team}
          onClose={() => setIsConfirmingDissolve(false)}
          onDissolved={() => navigate("/supervisor/teams")}
        />
      )}
    </div>
  );
}

export default SupervisorTeamDetails;
