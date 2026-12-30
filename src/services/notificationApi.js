import api from "./api";

// إشعارات الباكند. بنحفظها بنفس مكان الإشعارات المحلية (gradtrack-notifications)
// وبنفس الشكل، عشان صفحات الإشعارات وعداد الجرس يقروها بدون تغيير كبير.

const NOTIFICATIONS_KEY = "gradtrack-notifications";
const API_PREFIX = "api-";
const UPDATED_EVENT = "gradtrack-notifications-updated";

function readAll() {
  try {
    const saved = JSON.parse(localStorage.getItem(NOTIFICATIONS_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function webType(type = "") {
  if (type.startsWith("team_")) return "invitation";
  if (type.startsWith("task_") || type.startsWith("submission_")) return "task";
  return "general";
}

function webLink(type = "", forSupervisor) {
  if (type === "submission_uploaded") return "/supervisor/submissions";
  if (type.startsWith("task_") || type.startsWith("submission_")) {
    return forSupervisor ? "/supervisor/submissions" : "/student/tasks";
  }
  if (type === "team_invitation") return "/student/invitations";
  if (type.startsWith("team_")) return forSupervisor ? "/supervisor/teams" : "/student/team";
  return "";
}

function toWebNotification(notification, recipientKey, forSupervisor) {
  const apiId = String(notification._id);
  return {
    id: `${API_PREFIX}${apiId}`,
    apiId,
    recipientId: String(recipientKey),
    type: webType(notification.type),
    backendType: notification.type,
    title: notification.title,
    message: notification.message,
    link: webLink(notification.type, forSupervisor),
    createdAt: notification.createdAt,
    isRead: notification.isRead === true,
  };
}

// إرسال حالة "مقروء" للسيرفر للإشعارات اللي انقرت بهاد المتصفح.
export async function pushNotificationReads(recipientKey, serverUnreadIds) {
  const pending = readAll().filter(
    (item) =>
      item.apiId &&
      item.isRead === true &&
      String(item.recipientId) === String(recipientKey) &&
      (!serverUnreadIds || serverUnreadIds.has(item.apiId))
  );

  await Promise.allSettled(
    pending.map((item) => api.patch(`/notifications/${item.apiId}/read`))
  );
}

// جلب إشعارات المستخدم من الباكند وتحديث النسخة المحفوظة.
// recipientKey: الرقم الجامعي للطالب، أو id المشرف (نفس اللي بتستخدمه صفحاته).
export async function syncNotifications(recipientKey, { forSupervisor = false } = {}) {
  if (!recipientKey || !sessionStorage.getItem("gradtrack-token")) return;

  const { data } = await api.get("/notifications");
  const serverList = data.data || data.notifications || [];

  const localById = new Map(readAll().map((item) => [item.id, item]));
  const serverUnreadIds = new Set(
    serverList.filter((item) => !item.isRead).map((item) => String(item._id))
  );

  // إذا الإشعار انقرا هون قبل ما يوصل للسيرفر، منبعته هلأ ومنضله مقروء.
  await pushNotificationReads(recipientKey, serverUnreadIds);

  const fresh = serverList.map((item) => {
    const web = toWebNotification(item, recipientKey, forSupervisor);
    return localById.get(web.id)?.isRead ? { ...web, isRead: true } : web;
  });

  const others = readAll().filter(
    (item) =>
      !(String(item.recipientId) === String(recipientKey) && String(item.id).startsWith(API_PREFIX))
  );

  const next = [...others, ...fresh];
  const before = localStorage.getItem(NOTIFICATIONS_KEY);
  const after = JSON.stringify(next);

  // منبعت حدث التحديث بس إذا تغيّر إشي، عشان ما نعمل حلقة تحديثات.
  if (before !== after) {
    try {
      localStorage.setItem(NOTIFICATIONS_KEY, after);
      window.dispatchEvent(new Event(UPDATED_EVENT));
    } catch {
      // إذا التخزين مش متاح، الصفحات بتضل تعرض آخر نسخة.
    }
  }
}
