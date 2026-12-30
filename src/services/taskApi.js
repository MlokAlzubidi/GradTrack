import api from "./api";
import { fetchMyTeam, fetchSupervisedTeams } from "./teamApi";

// طلبات المهام والتسليمات للباكند.
// بعد كل طلب بنحدّث نسخة المهام المحفوظة بالمتصفح بنفس الشكل اللي بتستخدمه صفحات الويب،
// عشان الداشبورد وصفحات التقدم تضل تقرأها زي ما هي.

const TASKS_KEY = "gradtrack-team-tasks";

export const MAX_SUBMISSION_SIZE = 25 * 1024 * 1024;

const TASK_STATUS = {
  open: "To Do",
  in_progress: "In Progress",
  completed: "Completed",
};

const REVIEW_STATUS = {
  pending_review: "Pending Review",
  approved: "Reviewed",
  revision_requested: "Changes Requested",
};

const idOf = (value) => String(value?._id ?? value ?? "");

function readCachedTasks() {
  try {
    const tasks = JSON.parse(localStorage.getItem(TASKS_KEY) || "[]");
    return Array.isArray(tasks) ? tasks : [];
  } catch {
    return [];
  }
}

function writeCachedTasks(tasks) {
  try {
    localStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
  } catch {
    // الصفحات بتضل شغالة من الباكند حتى لو التخزين المحلي مش متاح.
  }
}

// تاريخ التسليم: الباكند بيخزنه كوقت كامل، والويب بيعرضه كيوم (YYYY-MM-DD).
export function toDateInput(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (number) => String(number).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// اليوم اللي بيختاره القائد بيصير آخر لحظة بهاد اليوم بالتوقيت المحلي.
function toDueDateTime(day) {
  if (!day) return null;
  return new Date(`${day}T23:59:59`).toISOString();
}

function toWebSubmission(submission, student) {
  return {
    id: idOf(submission),
    apiId: idOf(submission),
    studentId: String(student?.universityId || ""),
    studentName: student?.fullName || student?.name || "Student",
    fileName: submission.file?.originalName || "submission",
    fileType: submission.file?.mimeType || "application/octet-stream",
    fileSize: submission.file?.size,
    // علامة إنه الملف على السيرفر؛ التنزيل بيصير من downloadSubmission.
    fileData: "server",
    version: submission.version,
    isLate: submission.isLate === true,
    submittedAt: submission.submittedAt || submission.createdAt,
    reviewStatus: REVIEW_STATUS[submission.status] || "Pending Review",
    supervisorFeedback: submission.feedback || "",
    reviewedAt: submission.reviewedAt || null,
    reviewedBy: submission.reviewedAt ? "Academic Supervisor" : null,
  };
}

function toWebTask(task, team, submissions = []) {
  const assignedUserId = idOf(task.assignedTo);
  const assignee = team?.members?.find((member) => member.userId === assignedUserId);
  const latest = submissions[submissions.length - 1];

  return {
    id: idOf(task),
    apiId: idOf(task),
    teamId: idOf(task.team),
    teamName: team?.name || "",
    title: task.title,
    description: task.description || "",
    assigneeId: assignee?.universityId || "",
    assigneeUserId: assignedUserId,
    assigneeName: assignee?.name || "Team Member",
    dueDate: toDateInput(task.dueDate),
    status: TASK_STATUS[task.status] || "To Do",
    backendStatus: task.status,
    createdAt: task.createdAt,
    requiresSubmission: true,
    // كل تسليم بالباكند بيروح لمشرف الفريق للمراجعة.
    requiresSupervisorReview: true,
    submissions: latest ? [latest] : [],
    submittedFile: latest?.fileName || "",
  };
}

// Student

// جلب مهام فريق الطالب وتسليماته، وحفظها بنفس شكل الويب.
// القائد بيشوف كل مهام الفريق؛ العضو بيشوف المهام المسندة إله بس (حسب صلاحيات الباكند).
export async function syncStudentTasks() {
  const team = await fetchMyTeam();
  if (!team) return { team: null, tasks: [] };

  let student = null;
  try {
    student = JSON.parse(sessionStorage.getItem("gradtrack-current-student") || "null");
  } catch {
    student = null;
  }
  const isLeader = String(team.leaderId) === String(student?.universityId);

  const [tasksResponse, submissionsResponse] = await Promise.all([
    api.get(isLeader ? `/tasks/team/${team.id}` : "/tasks"),
    api.get("/submissions"),
  ]);

  const me = team.members.find((member) => member.universityId === String(student?.universityId));
  const submissionsByTask = new Map();
  for (const submission of submissionsResponse.data.data || []) {
    const taskId = idOf(submission.task);
    const list = submissionsByTask.get(taskId) || [];
    list.push(toWebSubmission(submission, { universityId: me?.universityId, fullName: me?.name }));
    submissionsByTask.set(taskId, list);
  }

  const tasks = (tasksResponse.data.data || [])
    .filter((task) => idOf(task.team) === team.id)
    .map((task) => toWebTask(task, team, submissionsByTask.get(idOf(task)) || []));

  // نستبدل مهام هاد الفريق بالنسخة الجديدة، ونخلي مهام الفرق الثانية.
  writeCachedTasks([
    ...readCachedTasks().filter((task) => String(task.teamId) !== team.id),
    ...tasks,
  ]);

  return { team, tasks };
}

export async function createTask({ title, description, teamId, assigneeUserId, dueDate }) {
  const { data } = await api.post("/tasks", {
    title,
    description,
    team: teamId,
    assignedTo: assigneeUserId,
    dueDate: toDueDateTime(dueDate),
  });
  return data.data;
}

export async function updateTask(taskId, { title, description, dueDate }) {
  const { data } = await api.patch(`/tasks/${taskId}`, {
    title,
    description,
    dueDate: toDueDateTime(dueDate),
  });
  return data.data;
}

export async function deleteTask(taskId) {
  await api.delete(`/tasks/${taskId}`);
}

// المهمة بتصير "In Progress" لما الطالب المكلّف يبدأ فيها.
export async function startTask(taskId) {
  const { data } = await api.patch(`/tasks/${taskId}/open`);
  return data.data;
}

export async function submitTaskFile(taskId, file) {
  const form = new FormData();
  form.append("taskId", taskId);
  form.append("file", file);
  const { data } = await api.post("/submissions", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data.submission;
}

// تنزيل ملف التسليم من السيرفر (للطالب صاحب التسليم أو مشرف الفريق).
export async function downloadSubmission(submissionId, fileName) {
  const response = await api.get(`/submissions/${submissionId}/file`, { responseType: "blob" });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName || "submission";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Supervisor

// جلب التسليمات اللي بتستنى مراجعة المشرف، وإضافتها للنسخة المحفوظة.
// التسليمات اللي راجعها المشرف من قبل بتضل محفوظة بهاد المتصفح.
export async function syncSupervisorSubmissions() {
  const [teams, response] = await Promise.all([
    fetchSupervisedTeams(),
    api.get("/submissions/pending"),
  ]);

  const tasks = readCachedTasks();
  const byId = new Map(tasks.map((task) => [String(task.id), task]));

  for (const submission of response.data.data || []) {
    const task = submission.task;
    if (!task) continue;
    const team = teams.find((item) => item.id === idOf(task.team));
    const webSubmission = toWebSubmission(submission, submission.submittedBy);
    const existing = byId.get(idOf(task)) || toWebTask(task, team);
    const others = (existing.submissions || []).filter((item) => item.id !== webSubmission.id);

    byId.set(idOf(task), {
      ...existing,
      ...toWebTask(task, team),
      submissions: [...others, webSubmission],
      submittedFile: webSubmission.fileName,
    });
  }

  writeCachedTasks([...byId.values()]);
  return { teams };
}

export async function reviewSubmission(submissionId, decision, feedback) {
  const status = decision === "Reviewed" ? "approved" : "revision_requested";
  const body = feedback ? { status, feedback } : { status };
  const { data } = await api.patch(`/submissions/${submissionId}/review`, body);
  return data.submission;
}
