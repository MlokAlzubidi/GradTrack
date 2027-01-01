import { useEffect, useState } from "react";
import StudentNavbar from "../../components/layout/StudentNavbar";
import { Link } from "react-router-dom";
import {
  FileText,
  FolderKanban,
  UsersRound,
  CalendarDays,
  Download,
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  FileCheck2,
} from "lucide-react";
import { useAuth } from "../../context/AuthContextState.js";
import { fetchMyTeam } from "../../services/teamApi";
import { fetchMyProject } from "../../services/projectApi";
import { downloadProposal, fetchProposalVersions, uploadProposal } from "../../services/proposalApi";
import "./SubmitProposal.css";

function formatDate(dateString) {
  if (!dateString) return "Not available";

  const date = new Date(dateString);

  if (Number.isNaN(date.getTime())) {
    return dateString;
  }

  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

// Turns a status like "Pending Review" into the CSS class "pending-review"
function getStatusClass(status) {
  return (status || "Pending Review")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function SubmitProposal() {
  const { user } = useAuth();
  const [pageData, setPageData] = useState({ student: user, team: null, project: null, proposal: null, teamStatus: "no-team", isLeader: false });
  const [isLoading, setIsLoading] = useState(true);

  const [proposalFile, setProposalFile] = useState(null);
  const [notes, setNotes] = useState("");
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("info");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fileInputKey, setFileInputKey] = useState(0);

  const {
    team,
    project,
    proposal,
    teamStatus,
    isLeader,
  } = pageData;
  const canSubmitProposal = !proposal || proposal.backendStatus === "revision_requested";

  useEffect(() => {
    let current = true;
    async function loadProposalData() {
      setIsLoading(true);
      try {
        const team = await fetchMyTeam();
        const project = team ? await fetchMyProject() : null;
        const versions = project ? await fetchProposalVersions(project) : [];
        if (!current) return;
        const leader = Boolean(team && String(team.leaderUserId) === String(user?._id));
        setPageData({ student: user, team, project, proposal: versions[0] || null, teamStatus: !team ? "no-team" : leader ? "leader" : "member", isLeader: leader });
      } catch (error) {
        if (current) showMessage(error.response?.data?.message || "Could not load proposal information.", "error");
      } finally { if (current) setIsLoading(false); }
    }
    loadProposalData();
    return () => { current = false; };
  }, [user]);

  function showMessage(text, type = "info") {
    setMessage(text);
    setMessageType(type);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage("");

    if (!team || !isLeader || !project) {
      showMessage("An active team, registered project, and Team Leader account are required.", "error");
      return;
    }
    if (!proposalFile) {
      showMessage("Please select your proposal document first.", "error");
      return;
    }
    const extension = proposalFile.name.split(".").pop()?.toLowerCase() || "";
    if (!["pdf", "doc", "docx"].includes(extension)) {
      showMessage("Please choose a PDF, DOC, or DOCX document.", "error");
      return;
    }
    if (proposalFile.size > 20 * 1024 * 1024) {
      showMessage("Files must be 20 MB or smaller.", "error");
      return;
    }
    setIsSubmitting(true);
    try {
      const savedProposal = await uploadProposal(project, proposalFile, notes.trim());
      setPageData((current) => ({ ...current, proposal: savedProposal }));
      setProposalFile(null);
      setNotes("");
      setFileInputKey((key) => key + 1);
      showMessage("Proposal submitted successfully. It is pending supervisor review.", "success");
    } catch (error) {
      showMessage(error.response?.data?.message || "Could not upload the proposal. Please try again.", "error");
    } finally { setIsSubmitting(false); }
    return;
  }

  return (
    <div className="submit-proposal-page student-layout">
      <StudentNavbar teamStatus={teamStatus} />

      <main className="submit-proposal-content">
        <header className="submit-proposal-header">
          <div className="submit-proposal-header-copy">
            <p className="submit-proposal-eyebrow">
              PROJECT WORKSPACE
            </p>

            <h1>Submit Proposal</h1>

            <p>
              Manage your project proposal, review its current
              status, and submit an updated document when needed.
            </p>
          </div>

          <div
            className="submit-proposal-header-icon"
            aria-hidden="true"
          >
            <FileCheck2 size={28} strokeWidth={1.7} />
          </div>
        </header>

        {isLoading ? <section className="submit-proposal-card proposal-empty-card" role="status">Loading project information…</section> : !team ? (
          <section className="submit-proposal-card proposal-empty-card">
            <div className="proposal-empty-icon">
              <UsersRound size={25} />
            </div>

            <div className="proposal-empty-copy">
              <h2>Create or join a team first</h2>
              <p>
                A graduation project proposal must belong to a
                registered team.
              </p>

              <Link
                className="submit-proposal-primary-link"
                to="/student/create-team"
              >
                Go to Create Team
                <ArrowRight size={16} />
              </Link>
            </div>
          </section>
        ) : !isLeader ? (
          <section className="submit-proposal-card proposal-empty-card">
            <div className="proposal-empty-icon">
              <FileText size={25} />
            </div>

            <div className="proposal-empty-copy">
              <span className="proposal-section-kicker">
                TEAM PROPOSAL
              </span>

              <h2>{project?.title || "Project Proposal"}</h2>

              <p className="proposal-team-leader">
                Team Leader: {team.leaderName || "Team Leader"}
              </p>

              {proposal ? (
                <div className="proposal-member-summary">
                  <div className="proposal-member-summary-row">
                    <span>Current status</span>

                    <span
                      className={`proposal-status-pill ${getStatusClass(
                        proposal.status
                      )}`}
                    >
                      {proposal.status}
                    </span>
                  </div>

                  <div className="proposal-member-summary-row">
                    <span>Submitted</span>
                    <strong>
                      {formatDate(proposal.submittedAt)}
                    </strong>
                  </div>

                  <div className="proposal-member-summary-row">
                    <span>Document</span>
                    <strong className="proposal-member-file-name">
                      {proposal.fileName}
                    </strong>
                  </div>
                </div>
              ) : (
                <p>
                  Your Team Leader has not submitted a proposal yet.
                </p>
              )}

              <p className="proposal-permission-note">
                Only the Team Leader can submit or update the proposal.
              </p>

              <Link
                className="submit-proposal-primary-link"
                to="/student/proposal-status"
              >
                View Proposal Status
                <ArrowRight size={16} />
              </Link>
            </div>
          </section>
        ) : !project ? (
          <section className="submit-proposal-card proposal-empty-card">
            <div className="proposal-empty-icon">
              <FolderKanban size={25} />
            </div>

            <div className="proposal-empty-copy">
              <span className="proposal-section-kicker">
                ONE MORE STEP
              </span>

              <h2>Register Your Project First</h2>

              <p>
                Add your project title, domain, and description
                before submitting its proposal.
              </p>

              <Link
                className="submit-proposal-primary-link"
                to="/student/project-registration"
              >
                Project Registration
                <ArrowRight size={16} />
              </Link>
            </div>
          </section>
        ) : (
          <>
            {/* Project overview */}
            <section className="submit-proposal-card project-overview-card">
              <div className="proposal-section-heading">
                <div className="proposal-section-icon">
                  <FolderKanban size={21} />
                </div>

                <div className="proposal-section-heading-copy">
                  <span className="proposal-section-kicker">
                    YOUR PROJECT
                  </span>

                  <h2>Project Information</h2>
                </div>

                <span className="proposal-team-chip">
                  <UsersRound size={14} />
                  {team.name}
                </span>
              </div>

              <div className="project-overview-body">
                <div className="project-overview-main">
                  <span className="project-overview-label">
                    PROJECT TITLE
                  </span>

                  <h3>{project.title}</h3>

                  {project.description && (
                    <p>{project.description}</p>
                  )}
                </div>

                <div className="project-overview-domain">
                  <span>Project domain</span>
                  <strong>
                    {project.domain || "Not specified"}
                  </strong>
                </div>
              </div>
            </section>

            {/* Current proposal */}
            <section className="submit-proposal-card current-proposal-card">
              <div className="proposal-section-heading">
                <div className="proposal-section-icon">
                  <FileText size={21} />
                </div>

                <div className="proposal-section-heading-copy">
                  <span className="proposal-section-kicker">
                    DOCUMENT OVERVIEW
                  </span>

                  <h2>Current Proposal</h2>
                </div>

                {proposal && (
                  <span
                    className={`proposal-status-pill ${getStatusClass(
                      proposal.status
                    )}`}
                  >
                    {proposal.status}
                  </span>
                )}
              </div>

              {!proposal ? (
                <div className="proposal-no-document">
                  <FileText size={22} />

                  <div>
                    <h3>No proposal submitted yet</h3>
                    <p>
                      Your first proposal will appear here after
                      you submit it for review.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <div className="submit-proposal-current">
                    <div className="proposal-file-icon">
                      <FileText size={24} />
                    </div>

                    <div className="proposal-file-details">
                      <strong className="proposal-file-name">
                        {proposal.fileName}
                      </strong>

                      <div className="proposal-file-meta">
                        <span>
                          <CalendarDays size={14} />
                          Submitted {formatDate(proposal.submittedAt)}
                        </span>

                        {proposal.revisionNumber > 1 && (
                          <span className="proposal-revision-label">
                            Revision {proposal.revisionNumber}
                          </span>
                        )}
                      </div>

                      {typeof proposal.fileSize === "number" && (
                        <span className="proposal-file-size">
                          {(proposal.fileSize / 1024).toFixed(1)} KB
                        </span>
                      )}
                    </div>

                    {proposal.apiId && (
                      <button type="button" onClick={() => downloadProposal(project.id, proposal.apiId, proposal.fileName)} className="submit-proposal-download">
                        <Download size={15} />
                        Download
                      </button>
                    )}
                  </div>

                  {proposal.supervisorFeedback && (
                    <div className="submit-proposal-feedback">
                      <div className="proposal-feedback-icon">
                        <AlertCircle size={18} />
                      </div>

                      <div>
                        <strong>Supervisor Feedback</strong>
                        <p>{proposal.supervisorFeedback}</p>
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>

            {/* Submission form */}
            <section className="submit-proposal-card proposal-form-card">
              <div className="proposal-section-heading">
                <div className="proposal-section-icon upload-section-icon">
                  <UploadCloud size={22} />
                </div>

                <div className="proposal-section-heading-copy">
                  <span className="proposal-section-kicker">
                    DOCUMENT WORKFLOW
                  </span>

                  <h2>
                    {proposal
                      ? "Submit Updated Proposal"
                      : "Proposal Submission"}
                  </h2>
                </div>
              </div>

              <p className="proposal-form-intro">
                {proposal
                  ? "Upload your revised document. The latest version will replace the current proposal for your team."
                  : "Upload your project proposal document and include any notes for your academic supervisor."}
              </p>

              <div className="proposal-file-guidelines">
                <div className="proposal-guideline-icon">
                  <CheckCircle2 size={18} />
                </div>

                <div>
                  <strong>Before you submit</strong>

                  <p>
                    Accepted formats: PDF, DOC, and DOCX.
                    Maximum file size: 20 MB.
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmit}>
                <div className="submit-proposal-field">
                  <label htmlFor="proposalFile">
                    Proposal Document
                  </label>

                  <div className="proposal-upload-box">
                    <div className="proposal-upload-icon">
                      <UploadCloud size={24} />
                    </div>

                    <div className="proposal-upload-copy">
                      <strong>Choose your proposal file</strong>
                      <span>
                        Select a PDF, DOC, or DOCX document
                      </span>
                    </div>

                    <input
                      key={fileInputKey}
                      id="proposalFile"
                      name="proposalFile"
                      type="file"
                      accept=".pdf,.doc,.docx"
                      onChange={(event) => {
                        setProposalFile(
                          event.target.files?.[0] ?? null
                        );
                        setMessage("");
                      }}
                      required
                    />
                  </div>

                  <span className="submit-proposal-hint">
                    PDF, DOC, DOCX · Maximum 20 MB
                  </span>
                </div>

                {proposalFile && (
                  <div className="submit-proposal-selected-file">
                    <div className="selected-file-icon">
                      <FileText size={19} />
                    </div>

                    <div className="selected-file-copy">
                      <strong>Selected file</strong>
                      <span>{proposalFile.name}</span>
                    </div>

                    <span className="selected-file-size">
                      {(proposalFile.size / 1024).toFixed(1)} KB
                    </span>
                  </div>
                )}

                <div className="submit-proposal-field">
                  <label htmlFor="proposalNotes">
                    Additional Notes
                    <span className="proposal-optional-label">
                      Optional
                    </span>
                  </label>

                  <textarea
                    id="proposalNotes"
                    name="proposalNotes"
                    value={notes}
                    onChange={(event) => {
                      setNotes(event.target.value);
                      setMessage("");
                    }}
                    placeholder="Add any notes for your supervisor..."
                    rows={4}
                    maxLength={2000}
                  />

                  <span className="submit-proposal-hint">
                    You can include revision notes or important details.
                  </span>
                </div>

                {proposal && !canSubmitProposal && <p className="submit-proposal-hint" role="status">A new version can be submitted after the supervisor requests changes.</p>}
                <button
                  type="submit"
                  className="submit-proposal-submit-button"
                  disabled={isSubmitting || !canSubmitProposal}
                >
                  {isSubmitting ? (
                    <>
                      <span className="proposal-button-spinner" />
                      Saving Proposal...
                    </>
                  ) : (
                    <>
                      <UploadCloud size={17} />
                      {proposal
                        ? "Submit Updated Proposal"
                        : "Submit for Review"}
                    </>
                  )}
                </button>

                {message && (
                  <p
                    className={`submit-proposal-message ${messageType}`}
                    role="status"
                    aria-live="polite"
                  >
                    {messageType === "success" ? (
                      <CheckCircle2 size={17} />
                    ) : (
                      <AlertCircle size={17} />
                    )}

                    <span>{message}</span>
                  </p>
                )}
              </form>
            </section>
          </>
        )}

      </main>
    </div>
  );
}

export default SubmitProposal;
