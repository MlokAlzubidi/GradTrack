
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Trash2 } from "lucide-react";
import StudentNavbar from "../../components/layout/StudentNavbar";
import { apiErrorMessage } from "../../services/teamApi";
import {
  createTask,
  deleteTask,
  syncStudentTasks,
  updateTask,
} from "../../services/taskApi";
import "./ManageTasks.css";

const CURRENT_STUDENT_KEY = "gradtrack-current-student";

function getCurrentStudent() {
  try {
    const savedStudent = sessionStorage.getItem(CURRENT_STUDENT_KEY);
    return savedStudent ? JSON.parse(savedStudent) : null;
  } catch {
    return null;
  }
}

function getTeamMembers(team, currentStudent) {
  if (!team) return [];

  return team.members.map((member) => ({
    id: member.universityId,
    userId: member.userId,
    name:
      member.universityId === String(currentStudent?.universityId) &&
      member.universityId === String(team.leaderId)
        ? `${member.name} (You — Team Leader)`
        : member.name,
  }));
}

function todayInput() {
  const now = new Date();
  const pad = (number) => String(number).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function ManageTasks() {
  const currentStudent = getCurrentStudent();

  const [currentTeam, setCurrentTeam] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const currentStudentId = currentStudent?.universityId || "";

  const isLeader = Boolean(
    currentTeam &&
      currentStudentId &&
      String(currentTeam.leaderId) === String(currentStudentId)
  );

  const teamMembers = getTeamMembers(currentTeam, currentStudent);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [requiresSupervisorReview, setRequiresSupervisorReview] =
    useState(false);

  const [message, setMessage] = useState("");
  const [editingTaskId, setEditingTaskId] = useState(null);

  const refreshTasks = useCallback(async () => {
    try {
      const result = await syncStudentTasks();
      setCurrentTeam(result.team);
      setTasks(result.tasks);
    } catch (error) {
      setMessage(apiErrorMessage(error, "Could not load the team tasks."));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshTasks();
  }, [refreshTasks]);

  function resetForm() {
    setEditingTaskId(null);
    setTitle("");
    setDescription("");
    setAssigneeId("");
    setDueDate("");
    setRequiresSupervisorReview(false);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage("");

    if (!currentTeam || !isLeader) {
      setMessage("Only the Team Leader can create or edit team tasks.");
      return;
    }

    if (!title.trim() || !description.trim() || !assigneeId || !dueDate) {
      setMessage("Please complete all fields.");
      return;
    }

    if (title.trim().length < 3) {
      setMessage("Task title must be at least 3 characters.");
      return;
    }

    if (dueDate < todayInput()) {
      setMessage("Due date must be today or later.");
      return;
    }

    const assignee = teamMembers.find(
      (member) => String(member.id) === String(assigneeId)
    );

    if (!assignee) {
      setMessage("Please select a current member of your team.");
      return;
    }

    const isEditing = editingTaskId !== null;

    setIsSaving(true);

    try {
      if (isEditing) {
        await updateTask(editingTaskId, {
          title: title.trim(),
          description: description.trim(),
          dueDate,
          requiresSupervisorReview,
        });
      } else {
        await createTask({
          title: title.trim(),
          description: description.trim(),
          teamId: currentTeam.id,
          assigneeUserId: assignee.userId,
          dueDate,
          requiresSupervisorReview,
        });
      }

      resetForm();
      await refreshTasks();

      setMessage(
        isEditing
          ? "Task updated successfully."
          : "Task created and saved for your team."
      );
    } catch (error) {
      setMessage(
        apiErrorMessage(error, "Could not save the task. Please try again.")
      );
    } finally {
      setIsSaving(false);
    }
  }

  function handleEdit(task) {
    if (!isLeader || task.teamId !== currentTeam?.id) {
      setMessage("You cannot edit this task.");
      return;
    }

    setEditingTaskId(task.id);
    setTitle(task.title || "");
    setDescription(task.description || "");
    setAssigneeId(String(task.assigneeId || ""));
    setDueDate(task.dueDate || "");
    setRequiresSupervisorReview(
      task.requiresSupervisorReview === true
    );

    setMessage("");

    document.querySelector(".manage-tasks-form-card")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  async function handleRemoveTask(task) {
    setMessage("");

    if (
      !currentTeam ||
      !isLeader ||
      task.teamId !== currentTeam.id
    ) {
      setMessage("You cannot remove this task.");
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to remove "${task.title}"? This action cannot be undone.`
    );

    if (!confirmed) return;

    setIsSaving(true);

    try {
      await deleteTask(task.id);

      if (editingTaskId === task.id) {
        resetForm();
      }

      await refreshTasks();
      setMessage(`"${task.title}" was removed successfully.`);
    } catch (error) {
      setMessage(
        apiErrorMessage(error, "Could not remove the task. Please try again.")
      );
    } finally {
      setIsSaving(false);
    }
  }

  function handleCancelEdit() {
    resetForm();
    setMessage("");
  }

  function getAssigneeName(task) {
    return (
      teamMembers.find(
        (member) => String(member.id) === String(task.assigneeId)
      )?.name ||
      task.assigneeName ||
      "Team Member"
    );
  }

  const teamStatus = currentTeam
    ? isLeader
      ? "leader"
      : "member"
    : currentStudent?.teamStatus || "no-team";

  return (
    <div className="manage-tasks-page student-layout">
      <StudentNavbar teamStatus={teamStatus} />

      <main className="manage-tasks-content">
        <header className="manage-tasks-header">
          <p className="manage-tasks-eyebrow">TEAM MANAGEMENT</p>

          <h1>Manage Tasks</h1>

          <p>
            {currentTeam
              ? `Create and assign tasks for ${currentTeam.name}.`
              : "Manage tasks for your graduation project team."}
          </p>
        </header>

        {isLoading ? (
          <section className="manage-tasks-form-card">
            <p>Loading team tasks...</p>
          </section>
        ) : !currentTeam ? (
          <section className="manage-tasks-form-card">
            <h2>No Team Found</h2>

            {message && (
              <p className="manage-tasks-message" role="status">
                {message}
              </p>
            )}

            <p>Create or join a team before managing its tasks.</p>

            <Link to="/student/create-team">
              Go to Create Team →
            </Link>
          </section>
        ) : !isLeader ? (
          <section className="manage-tasks-form-card">
            <h2>Team Leader Access Required</h2>

            <p>
              Only your Team Leader can create, assign, edit, or remove tasks.
              You can view your personal tasks and shared team tasks.
            </p>

            <Link to="/student/tasks">
              View My Tasks →
            </Link>
          </section>
        ) : (
          <>
            <section className="manage-tasks-form-card">
              <h2>
                {editingTaskId !== null
                  ? "Edit Task"
                  : "Create a New Task"}
              </h2>

              <p>
                Assign a task to any team member, including yourself.
              </p>

              <form onSubmit={handleSubmit}>
                <div className="manage-tasks-field">
                  <label htmlFor="taskTitle">Task Title</label>

                  <input
                    id="taskTitle"
                    name="taskTitle"
                    type="text"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder="e.g. Prepare project documentation"
                    maxLength={100}
                    required
                  />
                </div>

                <div className="manage-tasks-field">
                  <label htmlFor="taskDescription">Description</label>

                  <textarea
                    id="taskDescription"
                    name="taskDescription"
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    placeholder="Describe what needs to be completed"
                    rows={4}
                    maxLength={2000}
                    required
                  />
                </div>

                <div className="manage-tasks-form-row">
                  <div className="manage-tasks-field">
                    <label htmlFor="taskAssignee">Assign To</label>

                    <select
                      id="taskAssignee"
                      name="taskAssignee"
                      value={assigneeId}
                      onChange={(event) => setAssigneeId(event.target.value)}
                      disabled={editingTaskId !== null}
                      required
                    >
                      <option value="">Select a team member</option>

                      {teamMembers.map((member) => (
                        <option key={member.id} value={member.id}>
                          {member.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="manage-tasks-field">
                    <label htmlFor="taskDueDate">Due Date</label>

                    <input
                      id="taskDueDate"
                      name="taskDueDate"
                      type="date"
                      value={dueDate}
                      onChange={(event) => setDueDate(event.target.value)}
                      min={todayInput()}
                      required
                    />
                  </div>
                </div>

                <div className="manage-tasks-field">
                  <label
                    htmlFor="requiresSupervisorReview"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      id="requiresSupervisorReview"
                      name="requiresSupervisorReview"
                      type="checkbox"
                      checked={requiresSupervisorReview}
                      onChange={(event) =>
                        setRequiresSupervisorReview(event.target.checked)
                      }
                      style={{
                        width: "16px",
                        height: "16px",
                        cursor: "pointer",
                      }}
                    />

                    Requires Supervisor Review
                  </label>
                </div>

                <div className="manage-tasks-form-actions">
                  <button
                    type="submit"
                    className="manage-tasks-submit"
                    disabled={isSaving}
                  >
                    {editingTaskId !== null ? "Save Changes" : "Create Task"}
                  </button>

                  {editingTaskId !== null && (
                    <button
                      type="button"
                      className="manage-tasks-cancel"
                      onClick={handleCancelEdit}
                      disabled={isSaving}
                    >
                      Cancel
                    </button>
                  )}
                </div>

                {message && (
                  <p
                    className="manage-tasks-message"
                    role="status"
                    aria-live="polite"
                  >
                    {message}
                  </p>
                )}
              </form>
            </section>

            <section className="manage-tasks-list-section">
              <div className="manage-tasks-list-header">
                <h2>Team Tasks</h2>

                <span>
                  {tasks.length} {tasks.length === 1 ? "task" : "tasks"}
                </span>
              </div>

              {tasks.length === 0 ? (
                <div className="manage-tasks-empty">
                  <h3>No tasks yet</h3>

                  <p>
                    Create the first task for your team using the form above.
                  </p>
                </div>
              ) : (
                <div className="manage-tasks-list">
                  {tasks.map((task) => (
                    <article
                      className="manage-task-card"
                      key={`${task.teamId}-${task.id}`}
                    >
                      <div className="manage-task-card-header">
                        <h3>{task.title}</h3>

                        <span
                          className={`manage-task-status ${
                            task.status === "In Progress"
                              ? "in-progress"
                              : task.status === "Completed"
                                ? "completed"
                                : "to-do"
                          }`}
                        >
                          {task.status || "To Do"}
                        </span>
                      </div>

                      <p className="manage-task-description">
                        {task.description}
                      </p>

                      <div className="manage-task-meta">
                        <span>
                          <strong>Assigned to:</strong>{" "}
                          {getAssigneeName(task)}
                        </span>

                        <span>
                          <strong>Due:</strong> {task.dueDate}
                        </span>
                      </div>

                      <div className="manage-task-actions">
                        <button
                          type="button"
                          className="manage-task-edit"
                          onClick={() => handleEdit(task)}
                        >
                          Edit Task
                        </button>

                        <button
                          type="button"
                          className="manage-task-delete"
                          onClick={() => handleRemoveTask(task)}
                          disabled={isSaving}
                        >
                          <Trash2 size={15} />
                          Remove Task
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}

export default ManageTasks;
