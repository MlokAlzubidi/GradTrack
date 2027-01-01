
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import StudentNavbar from "../../components/layout/StudentNavbar";
import { useAuth } from "../../context/AuthContextState.js";
import { fetchMyTeam } from "../../services/teamApi";
import { fetchMyProject, fetchSupervisors, requestProjectSupervisor, saveMyProject } from "../../services/projectApi";
import "./ProjectRegistration.css";

// Ù…ÙØ§ØªÙŠØ­ Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª Ø§Ù„Ù…Ø´ØªØ±ÙƒØ© ÙÙŠ GradTrack.
function ProjectRegistration() {
  const { user } = useAuth();
  const [pageData, setPageData] = useState({ student: user, team: null, project: null, teamStatus: "no-team", isLeader: false });
  const [isLoading, setIsLoading] = useState(true);

  const [projectTitle, setProjectTitle] = useState(
    () => pageData.project?.title || ""
  );

  const [projectDomain, setProjectDomain] = useState(
    () => pageData.project?.domain || ""
  );

  const [projectDescription, setProjectDescription] = useState(
    () => pageData.project?.description || ""
  );

  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("info");
  const [supervisorId, setSupervisorId] = useState("");
  const [supervisors, setSupervisors] = useState([]);
  const [areSupervisorsLoading, setAreSupervisorsLoading] = useState(true);
  const [supervisorLoadError, setSupervisorLoadError] = useState("");
  const [supervisorRetry, setSupervisorRetry] = useState(0);
  const [legacyDraftFound, setLegacyDraftFound] = useState(false);
  // Ù…Ø³Ø§Ø± Ø§Ù„Ù…Ø´Ø±ÙÙŠÙ† Ø§Ù„ØªØ¬Ø±ÙŠØ¨ÙŠ Ù…ÙˆÙ‚ÙØ› Ø¬Ù„Ø³Ø§Øª Ø§Ù„Ø·Ù„Ø§Ø¨ Ø§Ù„Ø­Ù‚ÙŠÙ‚ÙŠØ© ØªØ¶Ù„ ØªØ³ØªØ®Ø¯Ù… API.
  const isRealStudentSession = user?.role === "student";

  useEffect(() => {
    let current = true;
    async function loadPage() {
      setIsLoading(true);
      try {
        const team = await fetchMyTeam();
        const project = team ? await fetchMyProject() : null;
        if (!current) return;
        const isLeader = Boolean(team && String(team.leaderUserId) === String(user?._id));
        setPageData({ student: user, team, project, isLeader, teamStatus: !team ? "no-team" : isLeader ? "leader" : "member" });
        let legacyDraft = null;
        if (!project) {
          try {
            const oldProjects = JSON.parse(localStorage.getItem("gradtrack-projects") || "[]");
            legacyDraft = Array.isArray(oldProjects) ? oldProjects.find((item) => String(item.teamId) === String(team?.id)) : null;
          } catch { legacyDraft = null; }
        }
        setLegacyDraftFound(Boolean(legacyDraft));
        setProjectTitle(project?.title || legacyDraft?.title || "");
        setProjectDomain(project?.domain || legacyDraft?.domain || "");
        setProjectDescription(project?.description || legacyDraft?.description || "");
        setSupervisorId(project?.supervisorId || legacyDraft?.requestedSupervisorId || legacyDraft?.supervisorId || "");
        if (legacyDraft) {
          setMessage("An older unsynced project draft was found in this browser. Review the fields and save to add it to GradTrack.");
          setMessageType("info");
        }
      } catch (error) {
        setMessage(error.response?.data?.message || "Could not load your project information.");
        setMessageType("error");
      } finally { if (current) setIsLoading(false); }
    }
    loadPage();
    return () => { current = false; };
  }, [user]);

  useEffect(() => {
    let isCurrent = true;

    async function loadSupervisors() {
      setSupervisorLoadError("");
      setAreSupervisorsLoading(true);

      if (!isRealStudentSession) {
        setSupervisors([]);
        setSupervisorLoadError("A valid student session is required to load supervisors.");
        setAreSupervisorsLoading(false);
        return;
      }

      try {
        const realSupervisors = await fetchSupervisors();
        if (isCurrent) setSupervisors(realSupervisors);
      } catch (error) {
        if (isCurrent) {
          setSupervisors([]);
          setSupervisorLoadError(
            error.response?.data?.message ||
              error.message ||
              "Could not load supervisors. Please try again."
          );
        }
      } finally {
        if (isCurrent) setAreSupervisorsLoading(false);
      }
    }

    loadSupervisors();
    return () => {
      isCurrent = false;
    };
  }, [isRealStudentSession, supervisorRetry]);

  const { team, project, teamStatus, isLeader } = pageData;
  const selectedSupervisor = supervisors.find(
    (item) => String(item.id) === String(supervisorId)
  );

  function showMessage(text, type = "info") {
    setMessage(text);
    setMessageType(type);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage("");

    if (!team || !isLeader) {
      showMessage("Only the Team Leader of an active team can register or edit its project.", "error");
      return;
    }
    const title = projectTitle.trim();
    const description = projectDescription.trim();
    if (!title || !projectDomain || !description) {
      showMessage("Please complete all required fields.", "error");
      return;
    }
    const needsAssignmentRequest = project?.supervisorRequestStatus !== "accepted" &&
      (project?.supervisorRequestStatus !== "pending" || String(project?.supervisorId) !== String(supervisorId));
    if (needsAssignmentRequest && (!selectedSupervisor || selectedSupervisor.acceptingSupervision !== true)) {
      showMessage("Please select a supervisor who is accepting new projects.", "error");
      return;
    }

    setIsLoading(true);
    try {
      let savedProject = await saveMyProject({ title, domain: projectDomain, description }, project);
      if (savedProject.supervisorRequestStatus !== "accepted" &&
          (savedProject.supervisorRequestStatus !== "pending" || String(savedProject.supervisorId) !== String(supervisorId))) {
        savedProject = await requestProjectSupervisor(supervisorId);
      }
      setPageData((current) => ({ ...current, project: savedProject }));
      setLegacyDraftFound(false);
      showMessage(savedProject.supervisorRequestStatus === "pending"
        ? "Project saved. Your supervisor assignment request is pending approval."
        : "Project information saved successfully.", "success");
    } catch (error) {
      showMessage(error.response?.data?.message || "Could not save your project. Please try again.", "error");
    } finally { setIsLoading(false); }
    return;
  }

  return (
    <div className="project-registration-page student-layout">
      <StudentNavbar teamStatus={teamStatus} />

      <main className="project-registration-content">
        <header className="project-registration-header">
          <p className="project-registration-eyebrow">
            GRADUATION PROJECT
          </p>

          <h1>Project Registration</h1>

          <p>
            Register your team's graduation project before
            submitting the proposal for supervisor review.
          </p>
        </header>

        {isLoading ? <section className="project-registration-card" role="status">Loading project information…</section> : !team ? (
          <section className="project-registration-card">
            <h2>You need to join a team first</h2>

            <p>
              Project registration is available to Team Leaders
              after a team has been created.
            </p>

            <Link to="/student/create-team">
              Go to Create Team â†’
            </Link>
          </section>
        ) : !isLeader ? (
          <section className="project-registration-card">
            <h2>{project?.title || "Project Information"}</h2>

            {project ? (
              <>
                <p>
                  <strong>Project Domain:</strong> {project.domain}
                </p>

                <p>{project.description}</p>

                <p><strong>Supervisor request:</strong> {project.supervisorRequestStatus}</p>
              </>
            ) : (
              <p>
                Your Team Leader has not registered the project yet.
              </p>
            )}

            <p>
              You can view your team's project information here.
              Only the Team Leader can register or edit it.
            </p>
          </section>
        ) : (
          <section className="project-registration-card">
            <h2>Project Information</h2>

            <p>
              Enter the basic information about your team's project.
            </p>

            <form onSubmit={handleSubmit}>
              {legacyDraftFound && <p role="status" className="project-registration-message info">This draft is still only stored in this browser. Saving will register it with GradTrack.</p>}
              <div className="project-registration-field">
                <label htmlFor="projectTitle">
                  Project Title
                </label>

                <input
                  id="projectTitle"
                  type="text"
                  value={projectTitle}
                  onChange={(event) => {
                    setProjectTitle(event.target.value);
                    setMessage("");
                  }}
                  placeholder="Enter your project title"
                  maxLength={150}
                  required
                />
              </div>

              <div className="project-registration-field">
                <label htmlFor="projectDomain">
                  Project Domain
                </label>

                <select
                  id="projectDomain"
                  value={projectDomain}
                  onChange={(event) => {
                    setProjectDomain(event.target.value);
                    setMessage("");
                  }}
                  required
                >
                  <option value="">Select a domain</option>
                  <option value="Web Development">
                    Web Development
                  </option>
                  <option value="Mobile Development">
                    Mobile Development
                  </option>
                  <option value="Software Engineering">
                    Software Engineering
                  </option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div className="project-registration-field">
                <label htmlFor="projectSupervisor">Academic Supervisor</label>
                <select id="projectSupervisor" value={supervisorId} onChange={(event) => { setSupervisorId(event.target.value); setMessage(""); }} required disabled={project?.supervisorRequestStatus === "accepted" || areSupervisorsLoading || Boolean(supervisorLoadError)}>
                  <option value="">{areSupervisorsLoading ? "Loading supervisorsâ€¦" : "Select a supervisor"}</option>
                  {supervisors.map((supervisor) => {
                    const unavailable = supervisor.acceptingSupervision !== true;
                    return (
                      <option key={supervisor.id} value={supervisor.id} disabled={unavailable}>
                        {supervisor.name}{supervisor.email ? ` Â· ${supervisor.email}` : ""}{supervisor.department ? ` Â· ${supervisor.department}` : ""}{unavailable ? " â€” Not accepting new projects" : ""}
                      </option>
                    );
                  })}
                </select>
                {supervisorLoadError && (
                  <>
                    <small role="alert">{supervisorLoadError}</small>
                    <button
                      type="button"
                      className="project-registration-retry-button"
                      onClick={() => setSupervisorRetry((attempt) => attempt + 1)}
                    >
                      Retry loading supervisors
                    </button>
                  </>
                )}
                {(project?.supervisorRequestStatus === "pending") && <small>Your request is awaiting supervisor approval.</small>}
                {(project?.supervisorRequestStatus === "rejected") && <small>Your previous request was declined. Select a supervisor to request again.</small>}
              </div>

              <div className="project-registration-field">
                <label htmlFor="projectDescription">
                  Project Description
                </label>

                <textarea
                  id="projectDescription"
                  value={projectDescription}
                  onChange={(event) => {
                    setProjectDescription(event.target.value);
                    setMessage("");
                  }}
                  placeholder="Describe the project idea and the problem it addresses"
                  rows={5}
                  maxLength={3000}
                  required
                />
              </div>

              <button type="submit" disabled={isLoading}>
                {isLoading ? "Saving..." : project ? "Save Changes" : "Register Project"}
              </button>

              {message && (
                <p
                  className={`project-registration-message ${messageType}`}
                  role="status"
                >
                  {message}
                </p>
              )}

              {project && (
                <p className="project-registration-saved-note">
                  Registered on{" "}
                  {new Date(project.createdAt).toLocaleDateString()}
                </p>
              )}
            </form>
          </section>
        )}
      </main>
    </div>
  );
}

export default ProjectRegistration;
