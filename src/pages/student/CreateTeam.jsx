
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import StudentNavbar from "../../components/layout/StudentNavbar";
import { apiErrorMessage, createTeam, fetchMyTeam } from "../../services/teamApi";
import "./CreateTeam.css";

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

function CreateTeam() {
  const [currentStudent] = useState(readCurrentStudent);

  const [teamStatus, setTeamStatus] = useState(
    currentStudent?.teamStatus ?? "no-team"
  );

  const [teamName, setTeamName] = useState("");
  const [message, setMessage] = useState("");
  const [createdTeamName, setCreatedTeamName] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // الطالب الذي لديه فريق لا يستطيع إنشاء فريق ثانٍ.
  const hasTeam = teamStatus !== "no-team";

  // نتأكد من الباكند إذا الطالب عنده فريق.
  useEffect(() => {
    let active = true;
    fetchMyTeam()
      .then((team) => {
        if (!active) return;
        const status = readCurrentStudent()?.teamStatus;
        setTeamStatus(team ? status || "member" : "no-team");
      })
      .catch(() => {
        // بنضل على الحالة المحفوظة إذا السيرفر مش متاح.
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage("");

    const trimmedTeamName = teamName.trim();

    if (trimmedTeamName.length < 3) {
      setMessage("Team name must be at least 3 characters.");
      return;
    }

    // نتأكد أن المستخدم سجّل دخوله أولًا.
    if (!currentStudent?.universityId) {
      setMessage("Please sign in before creating a team.");
      return;
    }

    if (hasTeam) {
      setMessage("You are already part of a team.");
      return;
    }

    setIsSubmitting(true);

    try {
      const team = await createTeam(trimmedTeamName);
      setTeamStatus("leader");
      setCreatedTeamName(team.name);
      setTeamName("");
    } catch (error) {
      setMessage(apiErrorMessage(error, "Could not create the team. Please try again."));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="create-team-page student-layout">
      <StudentNavbar teamStatus={teamStatus} />

      <main className="create-team-content">
        <header className="create-team-header">
          <p className="create-team-eyebrow">
            TEAM MANAGEMENT
          </p>

          <h1>{hasTeam ? "Your Team" : "Create Your Team"}</h1>

          <p>
            {hasTeam
              ? "Manage your graduation project team and organize your work."
              : "Create a team for your graduation project and start organizing your work with your teammates."}
          </p>
        </header>

        <section className="create-team-card">
          {hasTeam ? (
            <>
              <h2>
                {teamStatus === "leader"
                  ? "Your Team Is Ready"
                  : "You Are Already in a Team"}
              </h2>

              <p>
                {createdTeamName
                  ? `Your team "${createdTeamName}" has been created successfully.`
                  : teamStatus === "leader"
                    ? "You are the Team Leader. You can now manage your team and invite members."
                    : "You can view your team details and continue working with your teammates."}
              </p>

              <div className="create-team-note">
                <strong>Team size</strong>
                <p>
                  Each team can have up to four students,
                  including the Team Leader.
                </p>
              </div>

              <Link
                className="create-team-manage-link"
                to={
                  teamStatus === "leader"
                    ? "/student/manage-team"
                    : "/student/team"
                }
              >
                {teamStatus === "leader"
                  ? "Manage Your Team"
                  : "View My Team"}
                <span aria-hidden="true"> →</span>
              </Link>
            </>
          ) : (
            <>
              <h2>Team Information</h2>

              <p>
                You will automatically become the Team Leader
                after the team is successfully created.
              </p>

              <form onSubmit={handleSubmit}>
                <div className="create-team-field">
                  <label htmlFor="teamName">Team Name</label>

                  <input
                    id="teamName"
                    name="teamName"
                    type="text"
                    value={teamName}
                    onChange={(event) => {
                      setTeamName(event.target.value);
                      setMessage("");
                    }}
                    placeholder="Enter your team name"
                    maxLength={60}
                    required
                  />
                </div>

                <div className="create-team-note">
                  <strong>Team size</strong>
                  <p>
                    Each team can have up to four students,
                    including the Team Leader.
                  </p>
                </div>

                <button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? "Creating..." : "Create Team"}
                </button>

                {message && (
                  <p
                    className="create-team-message"
                    role="alert"
                  >
                    {message}
                  </p>
                )}
              </form>
            </>
          )}
        </section>
      </main>
    </div>
  );
}

export default CreateTeam;
