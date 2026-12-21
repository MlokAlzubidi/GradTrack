import { addNotification } from "./notifications.js";
import { DEMO_SUPERVISORS } from "./demoSupervisors.js";
import { DEMO_MODE_ENABLED } from "../config/demoMode.js";

const REGISTERED_SUPERVISORS_KEY = "gradtrack-registered-supervisors";
export const SUPERVISOR_AVAILABILITY_KEY = "gradtrack-supervisor-availability";
export const SUPERVISOR_AVAILABILITY_UPDATED_EVENT =
  "gradtrack-supervisor-availability-updated";

function getAvailabilityOverrides(migrateLegacySessionValue = false) {
  try {
    let savedValue = localStorage.getItem(SUPERVISOR_AVAILABILITY_KEY);

    // Migrate previously stored tab-scoped availability into the shared browser store.
    if (savedValue === null && migrateLegacySessionValue) {
      const legacyValue = sessionStorage.getItem(SUPERVISOR_AVAILABILITY_KEY);
      if (legacyValue !== null) {
        savedValue = legacyValue;
        localStorage.setItem(SUPERVISOR_AVAILABILITY_KEY, legacyValue);
      }
    }

    const saved = JSON.parse(savedValue || "{}");
    return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
}

export function getSupervisorAvailability(supervisorId, fallback) {
  if (supervisorId == null) return fallback;
  const overrides = getAvailabilityOverrides(true);
  const key = String(supervisorId);
  return Object.hasOwn(overrides, key) ? overrides[key] : fallback;
}

export function setSupervisorAvailability(supervisorId, acceptingSupervision) {
  if (supervisorId == null || typeof acceptingSupervision !== "boolean") return;
  const key = String(supervisorId);
  const overrides = getAvailabilityOverrides(true);
  try {
    localStorage.setItem(
      SUPERVISOR_AVAILABILITY_KEY,
      JSON.stringify({ ...overrides, [key]: acceptingSupervision })
    );
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(SUPERVISOR_AVAILABILITY_UPDATED_EVENT));
    }
  } catch {
    // Keep availability usable in the current profile view if storage is unavailable.
  }
}

function getRegisteredSupervisors() {
  try {
    const saved = JSON.parse(localStorage.getItem(REGISTERED_SUPERVISORS_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

export function getAllSupervisors() {
  // قائمة المشرفين التجريبية بتضل جاهزة بالكود، بس مخفية مؤقتًا.
  const demoProfiles = DEMO_MODE_ENABLED ? DEMO_SUPERVISORS.map(
    ({ id, staffId, name, department, role, isDemo, acceptingSupervision }) => ({
      id,
      staffId,
      name,
      ...(department ? { department } : {}),
      role,
      isDemo,
      ...(typeof acceptingSupervision === "boolean" ? { acceptingSupervision } : {}),
    })
  ) : [];
  const availabilityOverrides = getAvailabilityOverrides();
  const supervisors = DEMO_MODE_ENABLED
    ? [...demoProfiles, ...getRegisteredSupervisors()]
    : [];
  return supervisors.map((supervisor) => {
    const override = availabilityOverrides[String(supervisor.id)];
    return typeof override === "boolean"
      ? { ...supervisor, acceptingSupervision: override }
      : supervisor;
  });
}

export function authenticateSupervisor(identifier, password) {
  if (!DEMO_MODE_ENABLED) return null;
  const normalizedIdentifier = String(identifier || "").trim().toLowerCase();
  return getRegisteredSupervisors().find((supervisor) =>
    (String(supervisor.email || "").toLowerCase() === normalizedIdentifier ||
      String(supervisor.staffId || "").toLowerCase() === normalizedIdentifier) &&
    supervisor.password === password
  ) || null;
}

export function registerSupervisor({ name, email, staffId = "", password }) {
  if (!DEMO_MODE_ENABLED) {
    return { success: false, message: "Demo mode is disabled." };
  }
  const normalizedName = String(name || "").trim();
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const normalizedStaffId = String(staffId || "").trim();
  if (!normalizedName || !normalizedEmail || !password) {
    return { success: false, message: "Please complete all required fields." };
  }

  const supervisors = getAllSupervisors();
  if (supervisors.some((item) => String(item.email || "").toLowerCase() === normalizedEmail)) {
    return { success: false, message: "An account already uses this university email." };
  }
  if (normalizedStaffId && supervisors.some((item) => String(item.staffId || "").toLowerCase() === normalizedStaffId.toLowerCase())) {
    return { success: false, message: "An account already uses this staff ID." };
  }

  const account = {
    id: `supervisor-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: normalizedName,
    email: normalizedEmail,
    ...(normalizedStaffId ? { staffId: normalizedStaffId } : {}),
    password,
    role: "supervisor",
  };

  try {
    const existing = JSON.parse(localStorage.getItem(REGISTERED_SUPERVISORS_KEY) || "[]");
    if (!Array.isArray(existing)) throw new Error("Invalid supervisor account data.");
    localStorage.setItem(REGISTERED_SUPERVISORS_KEY, JSON.stringify([...existing, account]));
    return { success: true, supervisor: account };
  } catch {
    return { success: false, message: "Could not save your account. Please try again." };
  }
}

export const ASSIGNMENT_REQUESTS_KEY = "gradtrack-supervisor-assignment-requests";
export const TEAMS_STORAGE_KEY = "gradtrack-teams";
export const PROJECTS_STORAGE_KEY = "gradtrack-projects";
export const PROPOSALS_STORAGE_KEY = "gradtrack-proposals";
export const PROPOSALS_UPDATED_EVENT = "gradtrack-proposals-updated";
export const SUPERVISOR_ASSIGNMENTS_UPDATED_EVENT = "gradtrack-supervisor-assignments-updated";

export const sameId = (a, b) => a != null && b != null && String(a) === String(b);

export function readStorageArray(key) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

export function getAssignedTeamIds(supervisorId) {
  return new Set(readStorageArray(TEAMS_STORAGE_KEY)
    .filter((team) => team.supervisorAssignmentStatus === "accepted" && sameId(team.supervisorId, supervisorId))
    .map((team) => String(team.id)));
}

export function teamIsAssigned(team, supervisorId) {
  return team?.supervisorAssignmentStatus === "accepted" && sameId(team.supervisorId, supervisorId);
}

export function notifyAssignedSupervisorOfProposal(proposal) {
  const team = readStorageArray(TEAMS_STORAGE_KEY)
    .find((item) => sameId(item.id, proposal?.teamId));

  if (!teamIsAssigned(team, team?.supervisorId)) {
    return { notified: false, assignmentPending: true };
  }

  const revisionNumber = Number(proposal.revisionNumber) || 1;
  const proposalId = proposal.id || `proposal-${proposal.teamId}`;
  const title = revisionNumber > 1 ? "Proposal Resubmitted" : "Proposal Submitted";
  const saved = addNotification({
    id: `supervisor-proposal-${proposalId}-revision-${revisionNumber}`,
    recipientId: team.supervisorId,
    type: "proposal",
    title,
    message: `${proposal.submittedByName || "A Team Leader"} submitted ${
      revisionNumber > 1 ? "a revised proposal" : "a new proposal"
    } for "${proposal.projectTitle || "Untitled Project"}" from team "${team.name || proposal.teamName || "Student team"}".`,
    link: `/supervisor/proposals/${encodeURIComponent(proposalId)}`,
    relatedId: proposalId,
  });

  return { notified: saved, assignmentPending: false };
}

function dispatchAssignmentUpdate() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(SUPERVISOR_ASSIGNMENTS_UPDATED_EVENT));
  }
}

function clearStaleSupervisorReferences(record, staleSupervisorId) {
  const referencesStaleSupervisor =
    sameId(record.supervisorId, staleSupervisorId) ||
    sameId(record.requestedSupervisorId, staleSupervisorId);

  if (!referencesStaleSupervisor) return record;

  return {
    ...record,
    ...(sameId(record.supervisorId, staleSupervisorId) ? { supervisorId: null } : {}),
    ...(sameId(record.requestedSupervisorId, staleSupervisorId)
      ? { requestedSupervisorId: null }
      : {}),
    ...(record.supervisorAssignmentStatus === "pending"
      ? { supervisorAssignmentStatus: "unassigned" }
      : {}),
  };
}

export function createAssignmentRequest({ team, project, supervisorId, leader, validSupervisorIds }) {
  let teams = readStorageArray(TEAMS_STORAGE_KEY);
  const existingTeam = teams.find((item) => sameId(item.id, team.id));
  if (!existingTeam || !supervisorId) return { error: "Team or supervisor information is missing." };
  if (teamIsAssigned(existingTeam, supervisorId)) return { error: "This supervisor is already assigned to your team." };
  let requests = readStorageArray(ASSIGNMENT_REQUESTS_KEY);
  const pendingRequests = requests.filter((request) => sameId(request.teamId, team.id) && request.status === "pending");
  const validSupervisorIdSet = Array.isArray(validSupervisorIds)
    ? new Set(validSupervisorIds.map(String))
    : null;
  const existingPendingRequest = pendingRequests.find((request) =>
    !validSupervisorIdSet || validSupervisorIdSet.has(String(request.supervisorId))
  );

  if (existingPendingRequest) {
    return sameId(existingPendingRequest.supervisorId, supervisorId)
      ? { request: existingPendingRequest }
      : { error: "Your team already has a pending supervisor request." };
  }

  const stalePendingRequest = validSupervisorIdSet ? pendingRequests[0] : null;
  if (stalePendingRequest) {
    // الطلب القديم بنسكّره إذا المشرف انحذف، عشان الفريق يقدر يطلب مشرف ثاني.
    requests = requests.map((request) =>
      sameId(request.teamId, team.id) &&
      sameId(request.id, stalePendingRequest.id) &&
      request.status === "pending"
        ? { ...request, status: "rejected", decidedAt: new Date().toISOString() }
        : request
    );
    localStorage.setItem(ASSIGNMENT_REQUESTS_KEY, JSON.stringify(requests));

    const staleSupervisorId = stalePendingRequest.supervisorId;
    teams = teams.map((item) =>
      sameId(item.id, team.id)
        ? clearStaleSupervisorReferences(item, staleSupervisorId)
        : item
    );
    localStorage.setItem(TEAMS_STORAGE_KEY, JSON.stringify(teams));

    const projects = readStorageArray(PROJECTS_STORAGE_KEY);
    localStorage.setItem(
      PROJECTS_STORAGE_KEY,
      JSON.stringify(projects.map((item) =>
        sameId(item.teamId, team.id)
          ? clearStaleSupervisorReferences(item, staleSupervisorId)
          : item
      ))
    );
  }

  if (existingTeam.supervisorAssignmentStatus === "accepted") return { error: "Your team already has an assigned supervisor." };
  const request = { id: `assignment-${team.id}-${Date.now()}`, teamId: team.id, teamName: team.name, leaderId: leader.universityId, leaderName: leader.name, projectId: project.id, projectTitle: project.title, supervisorId: String(supervisorId), status: "pending", createdAt: new Date().toISOString() };
  const updatedTeams = teams.map((item) => sameId(item.id, team.id) ? { ...item, requestedSupervisorId: String(supervisorId), supervisorAssignmentStatus: "pending" } : item);
  const projects = readStorageArray(PROJECTS_STORAGE_KEY).map((item) => sameId(item.teamId, team.id) ? { ...item, requestedSupervisorId: String(supervisorId), supervisorAssignmentStatus: "pending" } : item);
  localStorage.setItem(TEAMS_STORAGE_KEY, JSON.stringify(updatedTeams));
  localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects));
  localStorage.setItem(ASSIGNMENT_REQUESTS_KEY, JSON.stringify([...requests, request]));
  addNotification({ id: `${request.id}-supervisor`, recipientId: supervisorId, type: "assignment", title: "New team assignment request", message: `${team.name} requested you as its supervisor.`, link: "/supervisor/assignments", relatedId: request.id });
  dispatchAssignmentUpdate();
  return { request };
}

export function decideAssignment(requestId, supervisorId, decision) {
  const requests = readStorageArray(ASSIGNMENT_REQUESTS_KEY);
  const request = requests.find((item) => sameId(item.id, requestId));
  if (!request || request.status !== "pending" || !sameId(request.supervisorId, supervisorId)) return { error: "This request is unavailable." };
  const status = decision === "accepted" ? "accepted" : "rejected";
  const teams = readStorageArray(TEAMS_STORAGE_KEY);
  if (!teams.some((team) => sameId(team.id, request.teamId))) return { error: "The requesting team could not be found." };
  localStorage.setItem(TEAMS_STORAGE_KEY, JSON.stringify(teams.map((team) => sameId(team.id, request.teamId) ? { ...team, supervisorId: status === "accepted" ? String(supervisorId) : null, requestedSupervisorId: null, supervisorAssignmentStatus: status } : team)));
  localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(readStorageArray(PROJECTS_STORAGE_KEY).map((project) => sameId(project.teamId, request.teamId) ? { ...project, supervisorId: status === "accepted" ? String(supervisorId) : null, requestedSupervisorId: null, supervisorAssignmentStatus: status } : project)));
  localStorage.setItem(ASSIGNMENT_REQUESTS_KEY, JSON.stringify(requests.map((item) => sameId(item.id, requestId) ? { ...item, status, decidedAt: new Date().toISOString() } : item)));
  if (status === "accepted") {
    readStorageArray(PROPOSALS_STORAGE_KEY)
      .filter((proposal) => sameId(proposal.teamId, request.teamId) && (proposal.status || "Pending Review") === "Pending Review")
      .forEach((proposal) => notifyAssignedSupervisorOfProposal(proposal));
  }
  dispatchAssignmentUpdate();
  const assignedSupervisor = getAllSupervisors().find((item) => sameId(item.id, supervisorId));
  addNotification({ id: `${request.id}-${status}`, recipientId: request.leaderId, type: "assignment", title: status === "accepted" ? "Supervisor request accepted" : "Supervisor request declined", message: status === "accepted" ? `${assignedSupervisor?.name || "Your requested supervisor"} accepted your team assignment.` : "Your supervisor request was declined. You can select another supervisor and send a new request.", link: "/student/project-registration", relatedId: request.id });
  return { request, status };
}

export function filterAssignedProjects(projects, supervisorId) {
  const ids = getAssignedTeamIds(supervisorId);
  return projects.filter((project) => ids.has(String(project.teamId)));
}
