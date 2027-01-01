import api from "./api";

const UPDATED_EVENT = "gradtrack-notifications-updated";

function webType(type = "") {
  if (type.startsWith("team_")) return "invitation";
  if (type.startsWith("project_") || type.startsWith("proposal_")) return "project";
  if (type.startsWith("task_") || type.startsWith("submission_")) return "task";
  return "general";
}

function webLink(type = "", forSupervisor = false) {
  if (type === "proposal_uploaded") return "/supervisor/proposals";
  if (type === "proposal_reviewed") return "/student/proposal-status";
  if (type === "project_supervisor_requested") return "/supervisor/assignments";
  if (type === "project_supervisor_decided") return "/student/project-registration";
  if (type === "submission_uploaded") return "/supervisor/submissions";
  if (type === "team_invitation") {
    return forSupervisor ? "/supervisor/teams" : "/student/invitations";
  }
  if (type === "team_invitation_declined") {
    return forSupervisor ? "/supervisor/teams" : "/student/manage-team";
  }
  if (type.startsWith("task_") || type.startsWith("submission_")) {
    return forSupervisor ? "/supervisor/submissions" : "/student/tasks";
  }
  if (type.startsWith("team_")) {
    return forSupervisor ? "/supervisor/teams" : "/student/team";
  }

  return forSupervisor ? "/supervisor/dashboard" : "/student/dashboard";
}

function toWebNotification(notification, forSupervisor) {
  const apiId = String(notification._id);

  return {
    id: apiId,
    apiId,
    type: webType(notification.type),
    backendType: notification.type,
    title: notification.title,
    message: notification.message,
    link: webLink(notification.type, forSupervisor),
    relatedId: notification.relatedEntity?.id
      ? String(notification.relatedEntity.id)
      : null,
    relatedModel: notification.relatedEntity?.model || null,
    createdAt: notification.createdAt,
    isRead: notification.isRead === true,
  };
}

function publish(notifications) {
  window.dispatchEvent(
    new CustomEvent(UPDATED_EVENT, { detail: notifications })
  );
}

export async function fetchNotifications({ forSupervisor = false } = {}) {
  const { data } = await api.get("/notifications");

  const notifications = (
    data.data || data.notifications || []
  ).map((item) => toWebNotification(item, forSupervisor));

  publish(notifications);

  return notifications;
}

// Notifications are always fetched from the API.
export async function syncNotifications(_recipientKey, options = {}) {
  if (!sessionStorage.getItem("gradtrack-token")) return [];

  return fetchNotifications(options);
}

export async function markNotificationAsRead(
  notificationId,
  { forSupervisor = false } = {}
) {
  const { data } = await api.patch(
    `/notifications/${notificationId}/read`
  );

  const notification = toWebNotification(data.data, forSupervisor);

  window.dispatchEvent(
    new CustomEvent("gradtrack-notification-read", {
      detail: notification,
    })
  );

  return notification;
}

export async function markAllNotificationsAsRead(
  notifications,
  options = {}
) {
  const results = await Promise.allSettled(
    notifications
      .filter((item) => !item.isRead)
      .map((item) =>
        markNotificationAsRead(item.apiId || item.id, options)
      )
  );

  const successfulNotifications = results
    .filter((result) => result.status === "fulfilled")
    .map((result) => result.value);

  const failedCount = results.filter(
    (result) => result.status === "rejected"
  ).length;

  const successfulIds = new Set(
    successfulNotifications.map((item) => item.apiId)
  );

  const updatedNotifications = notifications.map((item) =>
    successfulIds.has(item.apiId || item.id)
      ? { ...item, isRead: true }
      : item
  );

  publish(updatedNotifications);

  if (failedCount > 0) {
    const error = new Error(
      `Could not mark ${failedCount} notification(s) as read.`
    );

    error.updatedNotifications = updatedNotifications;
    throw error;
  }

  return updatedNotifications;
}