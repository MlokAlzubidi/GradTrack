
import { useCallback, useEffect, useState } from "react";
import StudentNavbar from "../../components/layout/StudentNavbar";
import { apiErrorMessage } from "../../services/teamApi";
import {
  downloadSubmission,
  MAX_SUBMISSION_SIZE,
  startTask,
  submitTaskFile,
  syncStudentTasks,
} from "../../services/taskApi";
import "./MyTasks.css";

const CURRENT_STUDENT_KEY = "gradtrack-current-student";

// قراءة بيانات الحساب الحالي من جلسة هذا التبويب.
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

// تنسيق تاريخ مراجعة المشرف.
function formatReviewDate(dateString) {
  if (!dateString) return "";

  const date = new Date(dateString);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toLocaleString();
}

// تحويل حالة المراجعة إلى class لتنسيقها باستخدام CSS.
function getReviewStatusClass(status) {
  return (status || "Pending Review")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function MyTasks() {
  const currentStudent = readCurrentStudent();
  const studentId = currentStudent?.universityId;

  const [currentTeam, setCurrentTeam] = useState(null);
  const [teamTasks, setTeamTasks] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [busyTaskId, setBusyTaskId] = useState("");
  const [pageError, setPageError] = useState("");

  const isLeader =
    Boolean(currentTeam) &&
    String(currentTeam.leaderId) === String(studentId);

  const teamStatus = currentTeam
    ? isLeader
      ? "leader"
      : "member"
    : "no-team";

  const [selectedFiles, setSelectedFiles] = useState({});
  const [messages, setMessages] = useState({});

  // تحميل المهام من الباكند، وتحديثها لما الطالب يرجع للصفحة.
  const refreshTasks = useCallback(async () => {
    try {
      const result = await syncStudentTasks();
      setCurrentTeam(result.team);
      setTeamTasks(result.tasks);
      setPageError("");
    } catch (error) {
      setPageError(apiErrorMessage(error, "Could not load your tasks."));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshTasks();
    window.addEventListener("focus", refreshTasks);
    return () => window.removeEventListener("focus", refreshTasks);
  }, [refreshTasks]);

  // نعرض للطالب المهام المسندة إليه باستخدام رقمه الجامعي.
  const myTasks = teamTasks.filter(
    (task) =>
      String(task.assigneeId) === String(studentId)
  );

  function setTaskMessage(taskId, text) {
    setMessages((current) => ({ ...current, [taskId]: text }));
  }

  // بدء العمل على المهمة (To Do ← In Progress).
  async function handleStartTask(taskId) {
    setBusyTaskId(taskId);
    try {
      await startTask(taskId);
      await refreshTasks();
      setTaskMessage(taskId, "Task status updated.");
    } catch (error) {
      setTaskMessage(taskId, apiErrorMessage(error, "Could not update the task status."));
    } finally {
      setBusyTaskId("");
    }
  }

  // اختيار ملف قبل إرساله.
  function handleFileChange(taskId, file) {
    setSelectedFiles((current) => ({
      ...current,
      [taskId]: file,
    }));

    setTaskMessage(taskId, "");
  }

  // رفع الملف على السيرفر، والمهمة بتصير Completed وبتروح للمشرف للمراجعة.
  async function handleSubmit(event, taskId) {
    event.preventDefault();

    // الاحتفاظ بمرجع النموذج قبل أي عملية async.
    const form = event.currentTarget;

    const selectedFile = selectedFiles[taskId];

    if (!selectedFile) {
      setTaskMessage(taskId, "Please select a file before submitting.");
      return;
    }

    if (selectedFile.size > MAX_SUBMISSION_SIZE) {
      setTaskMessage(taskId, "Files must be 25 MB or smaller. Please choose a smaller file.");
      return;
    }

    setBusyTaskId(taskId);
    try {
      await submitTaskFile(taskId, selectedFile);
      setSelectedFiles((current) => ({
        ...current,
        [taskId]: null,
      }));

      // تفريغ حقل الملف بعد نجاح الرفع.
      form.reset();
      await refreshTasks();
      setTaskMessage(taskId, "Submitted successfully! Your supervisor will review the file.");
    } catch (error) {
      setTaskMessage(taskId, apiErrorMessage(error, "Could not upload the file. Please try again."));
    } finally {
      setBusyTaskId("");
    }
  }

  async function handleDownload(submission) {
    try {
      await downloadSubmission(submission.apiId, submission.fileName);
    } catch (error) {
      setPageError(apiErrorMessage(error, "Could not download the file."));
    }
  }

  return (
    <div className="my-tasks-page student-layout">
      <StudentNavbar teamStatus={teamStatus} />

      <main className="my-tasks-content">
        <header className="my-tasks-header">
          <p className="my-tasks-eyebrow">TASK MANAGEMENT</p>

          <h1>My Tasks</h1>

          <p>
            View your assigned tasks, track their progress,
            and share your completed work with the team.
          </p>
        </header>

        {pageError && (
          <p className="my-task-message" role="alert">{pageError}</p>
        )}

        {isLoading ? (
          <section className="my-task-card">
            <p className="my-task-description">Loading your tasks...</p>
          </section>
        ) : !currentTeam ? (
          <section className="my-task-card">
            <h2>You are not in a team yet</h2>

            <p className="my-task-description">
              Join or create a team before accessing team tasks.
            </p>
          </section>
        ) : myTasks.length === 0 ? (
          <section className="my-task-card">
            <h2>No tasks assigned yet</h2>

            <p className="my-task-description">
              When your Team Leader assigns a task to you, it will
              appear here.
            </p>
          </section>
        ) : (
          <section className="my-tasks-list">
            {myTasks.map((task) => {
              // نحدد تسليم الطالب الحالي لهذه المهمة.
              const mySubmission = Array.isArray(task.submissions)
                ? task.submissions.find(
                    (submission) =>
                      String(submission.studentId) ===
                      String(studentId)
                  )
                : null;

              const reviewStatus =
                mySubmission?.reviewStatus || "Pending Review";

              const reviewStatusClass =
                getReviewStatusClass(reviewStatus);

              return (
                <article className="my-task-card" key={task.id}>
                  <div className="my-task-card-header">
                    <div>
                      <h2>{task.title}</h2>

                      <p className="my-task-description">
                        {task.description}
                      </p>
                    </div>

                    <span
                      className={`my-task-status ${(task.status || "To Do")
                        .toLowerCase()
                        .replace(" ", "-")}`}
                    >
                      {task.status || "To Do"}
                    </span>
                  </div>

                  <p className="my-task-due-date">
                    <strong>Due date:</strong>{" "}
                    <time dateTime={task.dueDate || ""}>
                      {task.dueDate || "Not specified"}
                    </time>
                  </p>

                  {task.status === "To Do" && (
                    <div className="my-task-status-control">
                      <span>Ready to begin?</span>
                      <button
                        type="button"
                        className="my-task-start-button"
                        onClick={() => handleStartTask(task.id)}
                        disabled={busyTaskId === task.id}
                      >
                        Start Task
                      </button>
                    </div>
                  )}

                  {task.requiresSubmission !== false && (
                    <form
                      className="my-task-submission"
                      onSubmit={(event) =>
                        handleSubmit(event, task.id)
                      }
                    >
                      <label htmlFor={`task-file-${task.id}`}>
                        Upload your task file
                      </label>

                      <input
                        id={`task-file-${task.id}`}
                        type="file"
                        onChange={(event) =>
                          handleFileChange(
                            task.id,
                            event.target.files?.[0] ?? null
                          )
                        }
                      />

                      <button type="submit" disabled={busyTaskId === task.id || mySubmission?.reviewStatus === "Pending Review" || mySubmission?.reviewStatus === "Reviewed"}>
                        {busyTaskId === task.id
                          ? "Uploading..."
                          : mySubmission
                          ? "Submit Revised File"
                          : "Submit File"}
                      </button>

                      {mySubmission && (
                        <p className="my-task-submitted-file">
                          Your latest submission:{" "}
                          {mySubmission.fileName}.{" "}
                          {mySubmission.reviewStatus === "Changes Requested"
                            ? "Upload a revised file below."
                            : mySubmission.reviewStatus === "Pending Review"
                              ? "You can upload a new version after the supervisor reviews it."
                              : "This submission has been approved."}
                        </p>
                      )}

                      {messages[task.id] && (
                        <p
                          className="my-task-message"
                          role="status"
                        >
                          {messages[task.id]}
                        </p>
                      )}
                    </form>
                  )}

                  {task.requiresSubmission === false &&
                    messages[task.id] && (
                      <p
                        className="my-task-message"
                        role="status"
                      >
                        {messages[task.id]}
                      </p>
                    )}

                  {/* Supervisor review and feedback */}
                  {mySubmission && (
                    <section
                      className="my-task-review-feedback"
                      aria-label="Supervisor submission feedback"
                    >
                      <div className="my-task-review-heading">
                        <div>
                          <span className="my-task-review-eyebrow">
                            SUPERVISOR FEEDBACK
                          </span>

                          <h3>Submission Review</h3>
                        </div>

                        <span
                          className={`my-task-review-status ${reviewStatusClass}`}
                        >
                          {reviewStatus}
                        </span>
                      </div>

                      <div className="my-task-review-file">
                        <strong>Submitted file</strong>
                        <button
                          type="button"
                          className="my-task-download-link"
                          onClick={() => handleDownload(mySubmission)}
                        >
                          {mySubmission.fileName}
                        </button>
                      </div>

                      {mySubmission.supervisorFeedback?.trim() ? (
                        <div className="my-task-review-comments">
                          <strong>Supervisor comments</strong>

                          <p>
                            {mySubmission.supervisorFeedback}
                          </p>
                        </div>
                      ) : (
                        <p className="my-task-review-pending-note">
                          {reviewStatus === "Pending Review"
                            ? "Your submission is awaiting review from the academic supervisor."
                            : "Your submission has been reviewed. No additional comments were provided."}
                        </p>
                      )}

                      {mySubmission.reviewedAt && (
                        <p className="my-task-review-date">
                          Reviewed by{" "}
                          {mySubmission.reviewedBy ||
                            "Academic Supervisor"}
                          {" · "}
                          {formatReviewDate(
                            mySubmission.reviewedAt
                          )}
                        </p>
                      )}

                      {reviewStatus === "Changes Requested" && (
                        <p className="my-task-review-action">
                          Please read the supervisor's comments
                          and submit a revised file.
                        </p>
                      )}

                      {reviewStatus === "Reviewed" && (
                        <p className="my-task-review-action reviewed">
                          Your submission has been reviewed.
                        </p>
                      )}
                    </section>
                  )}
                </article>
              );
            })}
          </section>
        )}
      </main>
    </div>
  );
}

export default MyTasks;
