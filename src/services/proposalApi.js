import api from "./api";

const statusLabels = {
  pending: "Pending Review",
  accepted: "Approved",
  revision_requested: "Changes Requested",
};

export function toWebProposal(proposal, project = {}) {
  const file = proposal.file || {};
  return {
    id: String(proposal._id),
    apiId: String(proposal._id),
    projectId: String(proposal.project?._id || proposal.project || project.id || ""),
    teamId: String(project.teamId || ""),
    teamName: project.teamName || "",
    projectTitle: project.title || "",
    projectDomain: project.domain || "",
    projectDescription: project.description || "",
    submittedBy: proposal.uploadedBy?.universityId || proposal.uploadedBy?._id || "",
    submittedByName: proposal.uploadedBy?.fullName || "Team Leader",
    fileName: file.originalName || file.fileName || "Proposal document",
    fileType: file.mimeType || "application/octet-stream",
    fileSize: file.size || 0,
    status: statusLabels[proposal.status] || "Pending Review",
    backendStatus: proposal.status,
    supervisorFeedback: proposal.reviewComment || "",
    reviewedAt: proposal.reviewedAt || null,
    reviewedBy: proposal.reviewedBy?.fullName || "",
    submittedAt: proposal.createdAt,
    revisionNumber: proposal.version || 1,
    notes: proposal.notes || "",
  };
}

export async function fetchProposalVersions(project) {
  if (!project?.id) return [];
  const { data } = await api.get(`/projects/${project.id}/proposals`);
  return (data.proposals || []).map((proposal) => toWebProposal(proposal, project));
}

export async function uploadProposal(project, file, notes = "") {
  const form = new FormData();
  form.append("proposal", file);
  form.append("notes", notes);
  const { data } = await api.post("/projects/me/proposals", form);
  return toWebProposal(data.proposal, project);
}

export async function reviewProposal(proposalId, decision, comment = "") {
  const decisions = {
    Approved: "accepted",
    Changes: "revision_requested",
    revision_requested: "revision_requested",
    accepted: "accepted",
  };

  const backendDecision = decisions[decision];

  if (!backendDecision) {
    throw new Error("Invalid proposal review decision.");
  }

  const { data } = await api.patch(
    `/projects/proposals/${proposalId}/review`,
    {
      decision: backendDecision,
      comment,
    }
  );

  return data.proposal;
}

export async function downloadProposal(projectId, proposalId, fileName) {
  const response = await api.get(`/projects/${projectId}/proposals/${proposalId}/file`, {
    responseType: "blob",
  });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName || "proposal";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
