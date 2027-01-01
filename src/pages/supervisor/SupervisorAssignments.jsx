import { useCallback, useEffect, useState } from "react";
import { Check, X, UsersRound } from "lucide-react";
import { apiErrorMessage } from "../../services/teamApi";
import {
  decideSupervisorRequest,
  fetchSupervisorRequests,
} from "../../services/projectApi";
import "./SupervisorAssignments.css";

export default function SupervisorAssignments() {
  const [requests, setRequests] = useState([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);

  const refresh = useCallback(async () => {
    setError("");

    try {
      setRequests(await fetchSupervisorRequests());
    } catch (requestError) {
      setError(
        apiErrorMessage(
          requestError,
          "Could not load assignment requests."
        )
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function decide(request, decision) {
    setSavingId(request.project.id);
    setMessage("");
    setError("");

    try {
      await decideSupervisorRequest(request.project.id, decision);

      setMessage(`Request ${decision}.`);

      await refresh();
    } catch (requestError) {
      setError(
        apiErrorMessage(
          requestError,
          "Could not update this request."
        )
      );
    } finally {
      setSavingId(null);
    }
  }

  return (
    <section className="supervisor-assignments-page">
      <header>
        <span>TEAM MANAGEMENT</span>
        <h2>Assignment Requests</h2>
        <p>Review requests addressed to your supervisor account.</p>
      </header>

      {message && (
        <p role="status" className="supervisor-assignment-message">
          {message}
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="supervisor-assignment-message error"
        >
          {error}
        </p>
      )}

      {loading ? (
        <p role="status">Loading assignment requests…</p>
      ) : requests.length === 0 ? (
        <div className="supervisor-assignment-empty">
          <UsersRound size={28} />
          <h3>No assignment requests</h3>
          <p>New requests addressed to you will appear here.</p>
        </div>
      ) : (
        <div className="supervisor-assignment-list">
          {requests.map(({ project, team, leader }) => (
            <article
              className="supervisor-assignment-card"
              key={project.id}
            >
              <div>
                <span
                  className={`supervisor-assignment-status ${project.supervisorRequestStatus}`}
                >
                  {project.supervisorRequestStatus}
                </span>

                <h3>{team?.name || "Student team"}</h3>

                <p>
                  <strong>Project:</strong>{" "}
                  {project.title || "Not registered"}
                </p>

                <p>
                  <strong>Team leader:</strong>{" "}
                  {leader?.fullName || "Team Leader"}
                </p>

                <small>
                  Requested{" "}
                  {new Date(project.createdAt).toLocaleDateString()}
                </small>
              </div>

              {project.supervisorRequestStatus === "pending" && (
                <div className="supervisor-assignment-actions">
                  <button
                    disabled={savingId === project.id}
                    onClick={() => decide({ project }, "accepted")}
                  >
                    <Check size={16} /> Accept
                  </button>

                  <button
                    disabled={savingId === project.id}
                    onClick={() => decide({ project }, "rejected")}
                  >
                    <X size={16} /> Decline
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}