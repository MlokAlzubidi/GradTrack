
import { useEffect, useState } from "react";
import StudentNavbar from "../../components/layout/StudentNavbar";
import { addNotification } from "../../utils/notifications";
import "./MyTasks.css";

const TASKS_STORAGE_KEY = "gradtrack-team-tasks";
const CURRENT_STUDENT_KEY = "gradtrack-current-student";
const TEAMS_STORAGE_KEY = "gradtrack-teams";
const MAX_FILE_SIZE = 500 * 1024;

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

// قراءة البيانات المحفوظة بأمان.
function readLocalArray(key) {
  try {
    const savedValue = localStorage.getItem(key);

    if (!savedValue) return [];

    const parsedValue = JSON.parse(savedValue);

    return Array.isArray(parsedValue) ? parsedValue : [];
  } catch {
    return [];
  }
}

// البحث عن فريق الطالب الحالي.
function getCurrentTeam(student) {
  if (!student?.universityId) return null;

  const teams = readLocalArray(TEAMS_STORAGE_KEY);

  if (student.teamId) {
    const team = teams.find(
      (item) => item.id === student.teamId
    );

    if (team) return team;
  }

  // احتياطًا إذا لم يكن teamId موجودًا في الحساب.
  return (
    teams.find((team) => {
      const memberIds = [
        team.leaderId,
        ...(Array.isArray(team.memberIds) ? team.memberIds : []),
        ...(Array.isArray(team.members)
          ? team.members.map(
              (member) => member.universityId || member.id
            )
          : []),
      ].filter(Boolean);

      return memberIds.some(
        (id) =>
          String(id) === String(student.universityId)
      );
    }) || null
  );
}

// حفظ قائمة المهام المشتركة كاملة حتى لا تتأثر الفرق الأخرى.
function saveTasks(updatedTasks) {
  try {
    localStorage.setItem(
      TASKS_STORAGE_KEY,
      JSON.stringify(updatedTasks)
    );

    return true;
  } catch {
    return false;
  }
}

// قراءة محتوى الملف حتى يظهر في Team Tasks.
function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(reader.result);

    reader.onerror = () =>
      reject(new Error("Could not read the selected file."));

    reader.readAsDataURL(file);
  });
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

function createSubmissionMetadata(taskId, studentId) {
  const submittedAt = new Date();
  return {
    id: `${taskId}-${studentId}-${submittedAt.getTime()}`,
    submittedAt: submittedAt.toISOString(),
  };
}

function MyTasks() {
  const currentStudent = readCurrentStudent();
  const currentTeam = getCurrentTeam(currentStudent);

  const studentId = currentStudent?.universityId;
  const studentName = currentStudent?.name || "Team Member";

  const isLeader =
    Boolean(currentTeam) &&
    String(currentTeam.leaderId) === String(studentId);

  const teamStatus = currentTeam
    ? isLeader
      ? "leader"
      : "member"
    : "no-team";

  const [allTasks, setAllTasks] = useState(() =>
    readLocalArray(TASKS_STORAGE_KEY)
  );

  const [selectedFiles, setSelectedFiles] = useState({});
  const [messages, setMessages] = useState({});

  // تحديث المهام إذا راجع المشرف التسليم من تبويب آخر.
  useEffect(() => {
    function refreshTasks(event) {
      if (
        !event ||
        !event.key ||
        event.key === TASKS_STORAGE_KEY
      ) {
        setAllTasks(readLocalArray(TASKS_STORAGE_KEY));
      }
    }

    window.addEventListener("storage", refreshTasks);
    window.addEventListener("focus", refreshTasks);

    return () => {
      window.removeEventListener("storage", refreshTasks);
      window.removeEventListener("focus", refreshTasks);
    };
  }, []);

  // نعرض المهام التابعة للفريق الحالي فقط.
  const teamTasks = currentTeam
    ? allTasks.filter(
        (task) =>
          task &&
          String(task.teamId) === String(currentTeam.id)
      )
    : [];

  // نعرض للطالب المهام المسندة إليه باستخدام رقمه الجامعي.
  const myTasks = teamTasks.filter(
    (task) =>
      String(task.assigneeId) === String(studentId)
  );

  // تحديث حالة المهمة وحفظها في المصدر المشترك.
  function handleStatusChange(taskId, newStatus) {
    if (!currentTeam || !studentId) return;

    const task = myTasks.find(
      (item) => item.id === taskId
    );

    if (!task) {
      setMessages((current) => ({
        ...current,
        [taskId]: "This task is not assigned to your account.",
      }));
      return;
    }

    const updatedTasks = allTasks.map((item) =>
      item.id === taskId &&
      String(item.teamId) === String(currentTeam.id)
        ? { ...item, status: newStatus }
        : item
    );

    if (!saveTasks(updatedTasks)) {
      setMessages((current) => ({
        ...current,
        [taskId]:
          "Could not save the status. Browser storage may be full.",
      }));
      return;
    }

    setAllTasks(updatedTasks);

    setMessages((current) => ({
      ...current,
      [taskId]: "Task status updated.",
    }));
  }

  // اختيار ملف قبل إرساله.
  function handleFileChange(taskId, file) {
    setSelectedFiles((current) => ({
      ...current,
      [taskId]: file,
    }));

    setMessages((current) => ({
      ...current,
      [taskId]: "",
    }));
  }

  // إرسال الملف وتسجيله ضمن تسليمات المهمة المشتركة.
  async function handleSubmit(event, taskId) {
    event.preventDefault();

    // الاحتفاظ بمرجع النموذج قبل أي عملية async.
    const form = event.currentTarget;

    if (!currentTeam || !studentId) {
      setMessages((current) => ({
        ...current,
        [taskId]: "Please sign in and join a team first.",
      }));
      return;
    }

    const task = myTasks.find(
      (item) => item.id === taskId
    );

    if (!task) {
      setMessages((current) => ({
        ...current,
        [taskId]: "This task is not assigned to your account.",
      }));
      return;
    }

    const selectedFile = selectedFiles[taskId];

    if (!selectedFile) {
      setMessages((current) => ({
        ...current,
        [taskId]: "Please select a file before submitting.",
      }));
      return;
    }

    if (selectedFile.size > MAX_FILE_SIZE) {
      setMessages((current) => ({
        ...current,
        [taskId]:
          "Files must be 500 KB or smaller. Please choose a smaller file.",
      }));
      return;
    }

    try {
      const fileData = await readFileAsDataUrl(selectedFile);
      const submissionMetadata = createSubmissionMetadata(taskId, studentId);

      const newSubmission = {
        id: submissionMetadata.id,
        studentId,
        studentName,
        fileName: selectedFile.name,
        fileType:
          selectedFile.type || "application/octet-stream",
        fileSize: selectedFile.size,
        fileData,
        submittedAt: submissionMetadata.submittedAt,

        // Only tasks explicitly assigned for supervisor review enter the review queue.
        reviewStatus:
          task.requiresSupervisorReview === true
            ? "Pending Review"
            : "Not Required",
        supervisorFeedback: "",
        reviewedAt: null,
        reviewedBy: null,
      };

      // قراءة أحدث نسخة قبل الحفظ للمحافظة على أي مراجعة
      // أو تعديل حصل منذ فتح الصفحة.
      const latestTasks = readLocalArray(TASKS_STORAGE_KEY);

      const latestTask = latestTasks.find(
        (item) =>
          item.id === taskId &&
          String(item.teamId) === String(currentTeam.id)
      );

      if (!latestTask) {
        setMessages((current) => ({
          ...current,
          [taskId]:
            "This task could not be found in saved data. Refresh and try again.",
        }));
        return;
      }

      const previousSubmissions = Array.isArray(
        latestTask.submissions
      )
        ? latestTask.submissions
        : [];

        const isResubmission = previousSubmissions.some(
  (submission) =>
    String(submission.studentId) === String(studentId)
);

      // نحتفظ بتسليمات الزملاء ونستبدل آخر تسليم لهذا الطالب.
      const otherSubmissions = previousSubmissions.filter(
        (submission) =>
          String(submission.studentId) !== String(studentId)
      );

      const updatedTasks = latestTasks.map((item) =>
        item.id === taskId &&
        String(item.teamId) === String(currentTeam.id)
          ? {
              ...item,
              status: "Completed",
              submittedFile: selectedFile.name,
              submissions: [
                ...otherSubmissions,
                newSubmission,
              ],
            }
          : item
      );

      if (!saveTasks(updatedTasks)) {
        setMessages((current) => ({
          ...current,
          [taskId]:
            "Could not save the submission. Try a smaller file.",
        }));
        return;
      }

// Notify the supervisor only when the task explicitly requires review.
      if (task.requiresSupervisorReview === true) {
        try {
          addNotification({
            id: `supervisor-task-${newSubmission.id}`,
            // الإشعار بروح للمشرف المعيّن للفريق، مش لحساب ديمو ثابت.
            recipientId: currentTeam.supervisorId,
            type: "task",
            title: isResubmission
              ? "Task Submission Updated"
              : "New Task Submission",
            message: `${studentName} ${
              isResubmission ? "resubmitted" : "submitted"
            } the task "${task.title}" for team "${currentTeam.name || "the team"}".`,
            link: "/supervisor/submissions",
            relatedId: newSubmission.id,
          });
        } catch {
          // Keep the successfully saved student submission intact.
        }
      }

      setAllTasks(updatedTasks);

      setSelectedFiles((current) => ({
        ...current,
        [taskId]: null,
      }));

      // تفريغ حقل الملف بعد نجاح الحفظ.
      form.reset();

      setMessages((current) => ({
        ...current,
        [taskId]:
          "Submitted successfully! Your team can view and download the file in Team Tasks.",
      }));
    } catch {
      setMessages((current) => ({
        ...current,
        [taskId]:
          "Could not read or save the selected file. Please try again.",
      }));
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

        {!currentTeam ? (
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

                  <div className="my-task-status-control">
                    <label htmlFor={`task-status-${task.id}`}>
                      Update status
                    </label>

                    <select
                      id={`task-status-${task.id}`}
                      value={task.status || "To Do"}
                      onChange={(event) =>
                        handleStatusChange(
                          task.id,
                          event.target.value
                        )
                      }
                    >
                      <option value="To Do">To Do</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Completed">Completed</option>
                    </select>
                  </div>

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

                      <button type="submit">
                        {mySubmission
                          ? "Submit Revised File"
                          : "Submit File"}
                      </button>

                      {mySubmission && (
                        <p className="my-task-submitted-file">
                          Your latest submission:{" "}
                          {mySubmission.fileName}. You can upload
                          a revised file if needed.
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
                        <span>{mySubmission.fileName}</span>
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
