import { apiClient } from '../../../services/api-client';
import type { PagedResponse } from '../../../types/api.types';
import type { Application, ApplicationStatus, ApplicationStatusHistory, ApplicationSummary, CreateApplicationRequest } from '../types/application.types';
import {
  getAllApplications,
  getApplicationById,
  getBeneficiaryByUserId,
} from '../../../services/demo-data.service';
import type { DemoApplication } from '../../../services/demo-data.service';
import type { UserResponse } from '../../../types/auth';

async function list(page = 0, size = 100): Promise<PagedResponse<ApplicationSummary>> {
  const { data } = await apiClient.get<PagedResponse<ApplicationSummary>>('/applications', { params: { page, size } });
  return data;
}
async function get(id: string): Promise<Application> {
  const { data } = await apiClient.get<Application>(`/applications/${id}`);
  return data;
}
async function create(request: CreateApplicationRequest): Promise<Application> {
  const { data } = await apiClient.post<Application>('/applications', request);
  return data;
}
async function setStatus(id: string, status: ApplicationStatus): Promise<Application> {
  const { data } = await apiClient.patch<Application>(`/applications/${id}/status`, { status });
  return data;
}
async function submit(id: string): Promise<Application> {
  const { data } = await apiClient.post<Application>(`/applications/${id}/submit`);
  return data;
}
async function decide(id: string, action: 'APPROVE' | 'REJECT' | 'CLARIFICATION', comment: string): Promise<Application> {
  const decision = action === 'CLARIFICATION' ? 'RETURN' : action;
  const { data } = await apiClient.post<Application>(`/applications/${id}/decision`, {
    decision,
    comment,
    ...(decision === 'REJECT' ? { publicRemark: comment } : {}),
  });
  return data;
}
async function history(id: string): Promise<ApplicationStatusHistory[]> {
  const { data } = await apiClient.get<ApplicationStatusHistory[]>(`/applications/${id}/history`);
  return data;
}
async function escalate(id: string, comment: string): Promise<unknown> {
  const { data } = await apiClient.post<unknown>(`/applications/${id}/escalate`, null, { params: { comment } });
  return data;
}
async function getAll(): Promise<DemoApplication[]> {
  return getAllApplications();
}

async function getById(id: string): Promise<DemoApplication | undefined> {
  return getApplicationById(id);
}

export function getApplicationsForRole(applications: DemoApplication[], user: UserResponse): DemoApplication[] {
  switch (user.role) {
    case 'BENEFICIARY': {
      const linked = getBeneficiaryByUserId(user.id);
      return linked ? applications.filter((application) => application.beneficiaryId === linked.id) : [];
    }
    case 'FIELD_OFFICER':
      return applications.filter((application) => application.status === 'FIELD_PENDING' && application.assignedOfficerId === user.id);
    case 'DISTRICT_OFFICER':
      return applications.filter((application) => ['DISTRICT_REVIEW', 'SECOND_REVIEW'].includes(application.status) && (user.regionIds ?? []).includes(application.regionId ?? -1));
    case 'FINANCE_APPROVER':
      return applications.filter((application) => ['FINANCE_REVIEW', 'BUDGET_HOLD'].includes(application.status));
    case 'ADMIN':
    default:
      return applications;
  }
}

export const applicationService = { list, get, create, setStatus, submit, decide, history, escalate, getAll, getById };