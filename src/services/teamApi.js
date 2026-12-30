import api from "./api";

// طلبات الفرق والدعوات للباكند.
// بعد كل طلب بنحدّث نسخة الفريق المحفوظة بالمتصفح،
// عشان الصفحات اللي لسا بتقرأ من التخزين المحلي (المهام والبروبوزال والداشبورد) تضل شغالة.

const TEAMS_KEY = "gradtrack-teams";
const STUDENT_KEY = "gradtrack-current-student";
export const MAX_TEAM_MEMBERS = 4;

export function apiErrorMessage(error, fallback) {
  if (!error?.response) {
    return "Could not reach the server. Please make sure the backend is running.";
  }
  const data = error.response.data;
  return data?.errors?.[0]?.message || data?.message || fallback;
}

const idOf = (value) => String(value?._id ?? value ?? "");

function toWebMember(user, leaderId) {
  const isLeader = idOf(user) === leaderId;
  return {
    id: String(user.universityId),
    userId: idOf(user),
    universityId: String(user.universityId),
    name: user.fullName || "Student",
    email: user.email || "",
    role: isLeader ? "leader" : "member",
  };
}

// تحويل الفريق من شكل الباكند للشكل اللي بتستخدمه صفحات الويب.
export function toWebTeam(team) {
  if (!team) return null;
  const leaderId = idOf(team.leader);
  const members = (team.members || []).map((member) => toWebMember(member, leaderId));
  const leader = members.find((member) => member.userId === leaderId);
  const supervisor = team.supervisor && typeof team.supervisor === "object" ? team.supervisor : null;

  return {
    id: idOf(team),
    name: team.name,
    status: team.status || "active",
    leaderId: leader?.universityId || "",
    leaderUserId: leaderId,
    leaderName: leader?.name || team.leader?.fullName || "Team Leader",
    memberIds: members.map((member) => member.universityId),
    members,
    supervisorId: supervisor ? idOf(supervisor) : team.supervisor ? idOf(team.supervisor) : null,
    supervisorName: supervisor?.fullName || "",
    // الباكند بيعيّن المشرف بس بعد ما يقبل الطلب، فوجوده معناه إن الطلب مقبول.
    ...(team.supervisor ? { supervisorAssignmentStatus: "accepted" } : {}),
    invitations: [],
    createdAt: team.createdAt,
  };
}

function readCachedTeams() {
  try {
    const teams = JSON.parse(localStorage.getItem(TEAMS_KEY) || "[]");
    return Array.isArray(teams) ? teams : [];
  } catch {
    return [];
  }
}

function readSessionStudent() {
  try {
    return JSON.parse(sessionStorage.getItem(STUDENT_KEY) || "null");
  } catch {
    return null;
  }
}

// حفظ الفرق المحدّثة بالتخزين المحلي، واستبدال النسخ القديمة.
export function cacheTeams(webTeams) {
  const incoming = webTeams.filter(Boolean);
  const incomingIds = new Set(incoming.map((team) => team.id));
  const incomingMembers = new Set(incoming.flatMap((team) => team.memberIds));

  const cached = readCachedTeams();
  const cachedById = new Map(cached.map((team) => [String(team.id), team]));

  // منحافظ على الحقول المحلية اللي بتستخدمها صفحات لسا مش مربوطة بالباكند.
  const merged = incoming.map((team) => ({ ...(cachedById.get(team.id) || {}), ...team }));

  const kept = cached
    .filter((team) => !incomingIds.has(String(team.id)))
    .map((team) => {
      // الطالب ما بيكون بفريقين، فبنشيله من أي نسخة قديمة.
      const memberIds = (team.memberIds || []).filter((id) => !incomingMembers.has(String(id)));
      const members = (team.members || []).filter(
        (member) => !incomingMembers.has(String(member.universityId || member.id))
      );
      return { ...team, memberIds, members };
    });

  try {
    localStorage.setItem(TEAMS_KEY, JSON.stringify([...kept, ...merged]));
  } catch {
    // الصفحات بتضل شغالة من الباكند حتى لو التخزين المحلي مش متاح.
  }
}

// تحديث فريق الطالب الحالي بالجلسة وبالتخزين المحلي.
function syncStudentTeam(webTeam) {
  const student = readSessionStudent();
  if (!student?.universityId) return;

  if (webTeam) {
    cacheTeams([webTeam]);
  } else {
    const teams = readCachedTeams().map((team) => ({
      ...team,
      memberIds: (team.memberIds || []).filter((id) => String(id) !== String(student.universityId)),
      members: (team.members || []).filter(
        (member) => String(member.universityId || member.id) !== String(student.universityId)
      ),
    }));
    try {
      localStorage.setItem(TEAMS_KEY, JSON.stringify(teams));
    } catch {
      // نفس السبب اللي فوق.
    }
  }

  const teamStatus = !webTeam
    ? "no-team"
    : webTeam.leaderId === String(student.universityId)
      ? "leader"
      : "member";

  sessionStorage.setItem(
    STUDENT_KEY,
    JSON.stringify({ ...student, teamStatus, teamId: webTeam?.id || null })
  );
}

// Student

export async function fetchMyTeam() {
  const { data } = await api.get("/teams/me");
  const team = toWebTeam(data.team);
  syncStudentTeam(team);
  return team;
}

export async function createTeam(name) {
  const { data } = await api.post("/teams", { name });
  const team = toWebTeam(data.team);
  syncStudentTeam(team);
  return team;
}

export async function fetchTeamInvitations(teamId) {
  const { data } = await api.get(`/teams/${teamId}/invitations`);
  return (data.invitations || []).map((invitation) => ({
    id: idOf(invitation),
    invitedStudentId: String(invitation.invitee?.universityId || ""),
    invitedStudentName: invitation.invitee?.fullName || "Student",
    createdAt: invitation.createdAt,
  }));
}

export async function inviteMember(teamId, universityId) {
  const { data } = await api.post(`/teams/${teamId}/invitations`, { universityId });
  return data.invitation;
}

export async function removeMember(teamId, memberUserId) {
  const { data } = await api.delete(`/teams/${teamId}/members/${memberUserId}`);
  const team = toWebTeam(data.team);
  syncStudentTeam(team);
  return team;
}

export async function leaveTeam(teamId) {
  await api.post(`/teams/${teamId}/leave`);
  syncStudentTeam(null);
}

export async function fetchMyInvitations() {
  const { data } = await api.get("/invitations/me");
  return (data.invitations || []).map((invitation) => ({
    id: idOf(invitation),
    teamId: idOf(invitation.team),
    teamName: invitation.team?.name || "Team invitation",
    memberCount: invitation.team?.members?.length || 0,
    leaderName: invitation.invitedBy?.fullName || "Team Leader",
    createdAt: invitation.createdAt,
  }));
}

export async function acceptInvitation(invitationId) {
  const { data } = await api.patch(`/invitations/${invitationId}/accept`);
  const team = toWebTeam(data.team);
  syncStudentTeam(team);
  return team;
}

export async function declineInvitation(invitationId) {
  await api.patch(`/invitations/${invitationId}/decline`);
}

// Supervisor

export async function fetchSupervisedTeams() {
  const { data } = await api.get("/teams/supervised");
  const teams = (data.teams || []).map(toWebTeam);
  cacheTeams(teams);
  return teams;
}

export async function fetchTeam(teamId) {
  const { data } = await api.get(`/teams/${teamId}`);
  const team = toWebTeam(data.team);
  cacheTeams([team]);
  return team;
}

export async function supervisorAddMember(teamId, universityId) {
  const { data } = await api.post(`/teams/${teamId}/supervisor/members`, { universityId });
  const team = toWebTeam(data.team);
  cacheTeams([team]);
  return team;
}

export async function supervisorRemoveMember(teamId, memberUserId) {
  const { data } = await api.delete(`/teams/${teamId}/supervisor/members/${memberUserId}`);
  const team = toWebTeam(data.team);
  cacheTeams([team]);
  return team;
}

export async function supervisorChangeLeader(teamId, memberUserId) {
  const { data } = await api.patch(`/teams/${teamId}/supervisor/leader`, { userId: memberUserId });
  const team = toWebTeam(data.team);
  cacheTeams([team]);
  return team;
}

export async function supervisorMoveMember(teamId, memberUserId, targetTeamId) {
  const { data } = await api.post(`/teams/${teamId}/supervisor/move`, {
    userId: memberUserId,
    targetTeamId,
  });
  const from = toWebTeam(data.from);
  const to = toWebTeam(data.to);
  cacheTeams([from, to]);
  return { from, to };
}

export async function supervisorDissolveTeam(teamId) {
  await api.post(`/teams/${teamId}/supervisor/dissolve`);
  try {
    localStorage.setItem(
      TEAMS_KEY,
      JSON.stringify(readCachedTeams().filter((team) => String(team.id) !== String(teamId)))
    );
  } catch {
    // نفس السبب اللي فوق.
  }
}
