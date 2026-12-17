export type UserRole = "ADMIN" | "MANAGER" | "WORKER";
export type ProjectStatus = "ACTIVE" | "ARCHIVED";
export type TaskStatus = "TODO" | "IN_PROGRESS" | "IN_REVIEW" | "REWORK" | "DONE";
export type SubmissionStatus = "PENDING" | "APPROVED" | "REJECTED";
export type ProofFileType = "PHOTO" | "DOCUMENT";

export interface Company {
  id: string;
  name: string;
  created_at: string;
}

export interface User {
  id: string;
  company_id: string;
  email: string;
  phone: string | null;
  name: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

export interface AuthSession {
  tokens: TokenPair;
  user: User;
  company: Company;
}

export interface AuthMe {
  user: User;
  company: Company;
}

export interface Invite {
  id: string;
  company_id: string;
  token: string;
  role: "MANAGER" | "WORKER";
  expires_at: string;
  used_at: string | null;
}

export interface InviteInfo {
  company_name: string;
  role: UserRole;
  expires_at: string;
}

export interface Project {
  id: string;
  company_id: string;
  title: string;
  address: string | null;
  status: ProjectStatus;
  created_at: string;
  tasks_count: number;
  done_count: number;
}

export interface TaskRequirement {
  id: string;
  task_id: string;
  min_photos: number;
  require_document: boolean;
  checklist_template: string[];
}

export interface Task {
  id: string;
  project_id: string;
  company_id: string;
  assignee_id: string | null;
  creator_id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  deadline: string | null;
  created_at: string;
  project_title: string | null;
  assignee_name: string | null;
  creator_name: string | null;
  requirements: TaskRequirement | null;
}

export interface ProofFile {
  id: string;
  file_key: string;
  file_url: string;
  file_type: ProofFileType;
  mime_type: string;
  size_bytes: number;
}

export interface ChecklistItem {
  label: string;
  checked: boolean;
  note?: string | null;
}

export interface ChecklistResult {
  id: string;
  items: ChecklistItem[];
}

export interface ProofSubmission {
  id: string;
  task_id: string;
  submitted_by_id: string;
  submitted_by_name: string | null;
  comment: string | null;
  status: SubmissionStatus;
  reviewer_id: string | null;
  reviewer_name: string | null;
  reviewer_comment: string | null;
  created_at: string;
  reviewed_at: string | null;
  files: ProofFile[];
  checklist_result: ChecklistResult | null;
}

export interface AuditLogItem {
  id: string;
  entity_type: string;
  entity_id: string;
  user_id: string | null;
  user_name: string | null;
  action: string;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface TaskDetail {
  task: Task;
  submissions: ProofSubmission[];
  audit_logs: AuditLogItem[];
}

export interface PresignResponse {
  upload_url: string;
  file_key: string;
  file_type: ProofFileType;
}

export interface DashboardStats {
  total_tasks: number;
  todo_count: number;
  in_progress_count: number;
  in_review_count: number;
  rework_count: number;
  done_count: number;
  overdue_count: number;
  review_queue: Task[];
}

export interface ReportRow {
  task_id: string;
  task_title: string;
  project_id: string;
  project_title: string;
  assignee_id: string | null;
  assignee_name: string | null;
  status: TaskStatus;
  deadline: string | null;
  created_at: string;
  submissions_count: number;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details: Record<string, unknown>;
  };
}
