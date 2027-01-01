import api from "./api";

export async function fetchSupervisors() {
  const { data } = await api.get("/users/supervisors");
  return (data.supervisors || []).map((item) => ({
    id: String(item.id),
    name: item.name,
    acceptingSupervision: item.acceptingSupervision === true,
  }));
}

export function toWebProject(project) {
  if (!project) return null;
  const team = project.team && typeof project.team === "object" ? project.team : null;
  return {
    id: String(project._id),
    teamId: String(team?._id || project.team || ""),
    teamName: team?.name || "",
    team: team ? {
      id: String(team._id),
      name: team.name,
      leaderName: team.leader?.fullName || "Team Leader",
      memberCount: Array.isArray(team.members) ? team.members.length : 0,
    } : null,
    title: project.title || "",
    domain: project.domain || "",
    description: project.description || "",
    supervisorId: project.supervisor
  ? String(project.supervisor._id || project.supervisor)
  : null,
    supervisorName: project.supervisor?.fullName || "",
    supervisorRequestStatus: project.supervisorRequestStatus || "not_requested",
    status: "Registered",
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
}

export async function fetchMyProject() {
  const { data } = await api.get("/projects/me");
  return toWebProject(data.project);
}

export async function saveMyProject(fields, existingProject) {
  const { data } = existingProject
    ? await api.patch("/projects/me", fields)
    : await api.post("/projects", fields);
  return toWebProject(data.project);
}

export async function requestProjectSupervisor(supervisorId) {
  const { data } = await api.post("/projects/me/supervisor-request", { supervisorId });
  return toWebProject(data.project);
}

export async function fetchSupervisorRequests() {
  const { data } = await api.get("/projects/supervisor-requests");
  return (data.requests || []).map((project) => ({
    project: toWebProject(project),
    team: project.team,
    leader: project.createdBy,
  }));
}

export async function decideSupervisorRequest(projectId, decision) {
  const { data } = await api.patch(`/projects/${projectId}/supervisor-request`, { decision });
  return toWebProject(data.project);
}

export async function fetchSupervisedProjects() {
  const { data } = await api.get("/projects/supervised");
  return (data.projects || []).map(toWebProject);
}
