
import {
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import { lazy, Suspense } from "react";
import PlaceholderPage from "../components/common/PlaceholderPage";
import RequireSupervisor from "../components/common/RequireSupervisor";
import RequireStudent from "../components/common/RequireStudent";
import "../styles/shared.css";

const Login = lazy(() => import("../pages/auth/Login"));
const Register = lazy(() => import("../pages/auth/Register"));
const RoleSelection = lazy(() => import("../pages/auth/RoleSelection"));
const SupervisorLogin = lazy(() => import("../pages/auth/SupervisorLogin"));
const SupervisorRegister = lazy(() => import("../pages/auth/SupervisorRegister"));
const ForgotPassword = lazy(() => import("../pages/auth/ForgotPassword"));

const StudentDashboard = lazy(() => import("../pages/student/StudentDashboard"));
const CreateTeam = lazy(() => import("../pages/student/CreateTeam"));
const MyTeam = lazy(() => import("../pages/student/MyTeam"));
const Invitations = lazy(() => import("../pages/student/Invitations"));
const ManageTeam = lazy(() => import("../pages/student/ManageTeam"));

const MyTasks = lazy(() => import("../pages/student/MyTasks"));
const ManageTasks = lazy(() => import("../pages/student/ManageTasks"));
const TeamTasks = lazy(() => import("../pages/student/TeamTasks"));
const TasksProgress = lazy(() => import("../pages/student/TasksProgress"));

const ProjectRegistration = lazy(() => import("../pages/student/ProjectRegistration"));
const SubmitProposal = lazy(() => import("../pages/student/SubmitProposal"));
const ProposalStatus = lazy(() => import("../pages/student/ProposalStatus"));

const Profile = lazy(() => import("../pages/student/Profile"));
const Notifications = lazy(() => import("../pages/student/Notifications"));

const SupervisorLayout = lazy(() => import("../components/layout/SupervisorLayout"));
const SupervisorProjects = lazy(() => import("../pages/supervisor/SupervisorProjects"));
const SupervisorProposals = lazy(() => import("../pages/supervisor/SupervisorProposals"));
const SupervisorSubmissions = lazy(() => import("../pages/supervisor/SupervisorSubmissions"));
const SupervisorDashboard = lazy(() => import("../pages/supervisor/SupervisorDashboard"));
const SupervisorTeams = lazy(() => import("../pages/supervisor/SupervisorTeams"));
const SupervisorTeamDetails = lazy(() => import("../pages/supervisor/SupervisorTeamDetails"));

const SupervisorProfile = lazy(() => import("../pages/supervisor/SupervisorProfile"));
const SupervisorNotifications = lazy(() => import("../pages/supervisor/SupervisorNotifications"));
const SupervisorAssignments = lazy(() => import("../pages/supervisor/SupervisorAssignments"));

function AppRoutes() {
  const location = useLocation();

  return (
    <div
      key={location.pathname}
      className="gradtrack-route-shell"
    >
      <Suspense
        fallback={
          <div className="route-loading" role="status" aria-live="polite">
            Loading page…
          </div>
        }
      >
        <Routes>
        {/* Main account selection */}
        <Route path="/" element={<RoleSelection />} />

        {/* Authentication */}
        <Route path="/login" element={<Login />} />

        <Route path="/register" element={<Register />} />

        <Route
          path="/forgot-password"
          element={<ForgotPassword />}
        />

        {/* Supervisor login */}
        <Route
          path="/supervisor/login"
          element={<SupervisorLogin />}
        />

        <Route
          path="/supervisor/register"
          element={<SupervisorRegister />}
        />

        {/* Student Dashboard */}
        <Route
          path="/student/dashboard"
          element={<RequireStudent><StudentDashboard /></RequireStudent>}
        />

        {/* Team Management */}
        <Route
          path="/student/create-team"
          element={<RequireStudent><CreateTeam /></RequireStudent>}
        />

        <Route
          path="/student/team"
          element={<RequireStudent><MyTeam /></RequireStudent>}
        />

        <Route
          path="/student/invitations"
          element={<RequireStudent><Invitations /></RequireStudent>}
        />

        <Route
          path="/student/manage-team"
          element={<RequireStudent><ManageTeam /></RequireStudent>}
        />

        {/* Student Profile and Notifications */}
        <Route
          path="/student/profile"
          element={<RequireStudent><Profile /></RequireStudent>}
        />

        <Route
          path="/student/notifications"
          element={<RequireStudent><Notifications /></RequireStudent>}
        />

        {/* Tasks */}
        <Route
          path="/student/tasks"
          element={<RequireStudent><MyTasks /></RequireStudent>}
        />

        <Route
          path="/student/manage-tasks"
          element={<RequireStudent><ManageTasks /></RequireStudent>}
        />

        <Route
          path="/student/team-tasks"
          element={<RequireStudent><TeamTasks /></RequireStudent>}
        />

        <Route
          path="/student/tasks-progress"
          element={<RequireStudent><TasksProgress /></RequireStudent>}
        />

        {/* Project and Proposal */}
        <Route
          path="/student/project-registration"
          element={<RequireStudent><ProjectRegistration /></RequireStudent>}
        />

        <Route
          path="/student/submit-proposal"
          element={<RequireStudent><SubmitProposal /></RequireStudent>}
        />

        <Route
          path="/student/proposal-status"
          element={<RequireStudent><ProposalStatus /></RequireStudent>}
        />

        {/* Protected Supervisor routes */}
        <Route
          path="/supervisor"
          element={<RequireSupervisor />}
        >
          {/* Shared Supervisor Layout */}
          <Route element={<SupervisorLayout />}>
            <Route
              index
              element={<Navigate to="dashboard" replace />}
            />

            <Route
  path="dashboard"
  element={<SupervisorDashboard />}
/>

            <Route
              path="teams"
              element={<SupervisorTeams />}
            />

            <Route
              path="teams/:teamId"
              element={<SupervisorTeamDetails />}
            />

            <Route
  path="projects"
  element={<SupervisorProjects />}
/>
            <Route path="assignments" element={<SupervisorAssignments />} />

    <Route
  path="proposals"
  element={<SupervisorProposals />}
/>
    <Route
      path="proposals/:proposalId"
      element={<SupervisorProposals />}
    />

            <Route
  path="submissions"
  element={<SupervisorSubmissions />}
/>
<Route
  path="notifications"
  element={<SupervisorNotifications />}
/>

            <Route
  path="profile"
  element={<SupervisorProfile />}
/>
          </Route>
        </Route>

        {/* Compatibility with the previous dashboard URL */}
        <Route
          path="/team-leader/dashboard"
          element={
            <Navigate to="/student/dashboard" replace />
          }
        />

        {/* Unknown routes */}
        <Route
          path="*"
          element={<PlaceholderPage title="Page Not Found" />}
        />
        </Routes>
      </Suspense>
    </div>
  );
}

export default AppRoutes;
