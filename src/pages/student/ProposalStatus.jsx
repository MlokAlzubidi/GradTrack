
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import StudentNavbar from "../../components/layout/StudentNavbar";
import { useAuth } from "../../context/AuthContextState.js";
import { fetchMyTeam } from "../../services/teamApi";
import { fetchMyProject } from "../../services/projectApi";
import { downloadProposal, fetchProposalVersions } from "../../services/proposalApi";
import "./ProposalStatus.css";

// Ù…ÙØ§ØªÙŠØ­ Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª Ø§Ù„Ù…Ø´ØªØ±ÙƒØ© Ø¨ÙŠÙ† ØµÙØ­Ø§Øª GradTrack.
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

function ProposalStatus() {
  const { user } = useAuth();
  const [pageData, setPageData] = useState({ student: user, team: null, project: null, proposal: null, teamStatus: "no-team" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const { student, team, project, proposal, teamStatus } = pageData;

  useEffect(() => {
    let current = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const team = await fetchMyTeam();
        const project = team ? await fetchMyProject() : null;
        const versions = project ? await fetchProposalVersions(project) : [];
        const isLeader = Boolean(team && String(team.leaderUserId) === String(user?._id));
        if (current) setPageData({ student: user, team, project, proposal: versions[0] || null, teamStatus: !team ? "no-team" : isLeader ? "leader" : "member" });
      } catch (requestError) {
        if (current) setError(requestError.response?.data?.message || "Could not load proposal status.");
      } finally { if (current) setLoading(false); }
    }
    load();
    return () => { current = false; };
  }, [user]);

  const status = proposal?.status || "Pending Review";

  const statusClass = status
    .toLowerCase()
    .replace(/\s+/g, "-");

  const projectTitle =
    proposal?.projectTitle ||
    project?.title ||
    "Untitled Project";

  return (
    <div className="proposal-status-page student-layout">
      <StudentNavbar teamStatus={teamStatus} />

      <main className="proposal-status-content">
        <header className="proposal-status-header">
          <p className="proposal-status-eyebrow">
            PROJECT & PROPOSAL
          </p>

          <h1>Proposal Status & Feedback</h1>

          <p>
            Track your graduation project proposal and review
            feedback provided by your academic supervisor.
          </p>
        </header>

        {loading && <section className="proposal-status-card" role="status">Loading proposal statusâ€¦</section>}
        {error && <section className="proposal-status-card" role="alert">{error}</section>}

        {!loading && !error && !student ? (
          <section className="proposal-status-card">
            <h2>Please sign in first</h2>

            <p>
              Sign in to view your team's proposal status.
            </p>

            <Link to="/login">
              Go to Login â†’
            </Link>
          </section>
        ) : !loading && !error && !team ? (
          <section className="proposal-status-card">
            <h2>You are not in a team yet</h2>

            <p>
              Proposal status will be available after you create
              or join a graduation project team.
            </p>

            <Link to="/student/invitations">
              View Invitations â†’
            </Link>
          </section>
        ) : !loading && !error && !proposal ? (
          <section className="proposal-status-card proposal-status-empty">
            <div className="proposal-status-card-heading">
              <div>
                <p className="proposal-status-label">
                  PROJECT TITLE
                </p>

                <h2>
                  {project?.title || "No project registered yet"}
                </h2>
              </div>

              <span className="proposal-status-badge not-submitted">
                Not Submitted
              </span>
            </div>

            <p>
              {project
                ? "Your project is registered, but your Team Leader has not submitted a proposal for supervisor review yet."
                : "Your team has not registered its project yet. Project registration comes before proposal submission."}
            </p>

            {teamStatus === "leader" && (
              <Link
                to={
                  project
                    ? "/student/submit-proposal"
                    : "/student/project-registration"
                }
              >
                {project
                  ? "Submit Proposal â†’"
                  : "Register Project â†’"}
              </Link>
            )}
          </section>
        ) : !loading && !error ? (
          <>
            <section className="proposal-status-card">
              <div className="proposal-status-card-heading">
                <div>
                  <p className="proposal-status-label">
                    PROJECT TITLE
                  </p>

                  <h2>{projectTitle}</h2>

                  <p className="proposal-status-team-name">
                    Team: {team.name}
                  </p>
                </div>

                <span
                  className={`proposal-status-badge ${statusClass}`}
                >
                  {status}
                </span>
              </div>

              <div className="proposal-status-meta">
                <span>Submitted on</span>

                <time dateTime={proposal.submittedAt || ""}>
                  {formatDate(proposal.submittedAt)}
                </time>
              </div>

              {proposal.fileName && (
                <div className="proposal-status-file">
                  <div className="proposal-status-file-info">
                    <strong>Proposal Document</strong>
                    <span>{proposal.fileName}</span>
                  </div>

                  {proposal.apiId && <button type="button" className="proposal-status-download" onClick={() => downloadProposal(project.id, proposal.apiId, proposal.fileName)}>Download</button>}
                </div>
              )}

              {proposal.notes && (
                <div className="proposal-status-notes">
                  <h3>Notes Submitted to Supervisor</h3>
                  <p>{proposal.notes}</p>
                </div>
              )}
            </section>

            <section className="proposal-feedback-card">
              <div className="proposal-feedback-heading">
                <span
                  className="proposal-feedback-icon"
                  aria-hidden="true"
                >
                  ðŸ’¬
                </span>

                <div>
                  <h2>Supervisor Feedback</h2>

                  <p>
                    Review the feedback provided for your proposal.
                  </p>
                </div>
              </div>

              {proposal.supervisorFeedback ? (
                <div className="proposal-feedback-content">
                  <p>{proposal.supervisorFeedback}</p>
                </div>
              ) : (
                <div className="proposal-feedback-empty">
                  <p>
                    {status === "Pending Review"
                      ? "Your proposal is waiting for supervisor review. Feedback will appear here when the supervisor responds."
                      : "No feedback has been recorded for this proposal yet."}
                  </p>
                </div>
              )}
            </section>

            {status === "Changes Requested" && (
              <section className="proposal-revision-notice">
                <h2>Revision Required</h2>

                <p>
                  The Team Leader should update the proposal
                  according to the supervisor's feedback and
                  submit the revised version for review.
                </p>

                {teamStatus === "leader" && (
                  <Link to="/student/submit-proposal">
                    Submit Revised Proposal â†’
                  </Link>
                )}
              </section>
            )}

            {status === "Approved" && (
              <section className="proposal-revision-notice">
                <h2>Proposal Approved</h2>

                <p>
                  Your supervisor has approved the current proposal.
                </p>
              </section>
            )}
          </>
        ) : null}

      </main>
    </div>
  );
}

export default ProposalStatus;
